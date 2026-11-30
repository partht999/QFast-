import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { sanitizeRealtimePayload } from '../access/access.rules';
import { AccessService } from '../access/access.service';
import { allowedOrigins, originIsAllowed } from '../../common/cors';

/**
 * Realtime channel.
 *
 * Rooms:
 *  - business_<id>: staff only. The socket must present a valid access token
 *    (handshake `auth.token`) for a user with an active Staff row in that business.
 *  - order_<id> / queue_<id>: guests. The id itself is the capability (unguessable cuid),
 *    and every payload is passed through sanitizeRealtimePayload, which strips
 *    names, phone numbers and notes.
 *
 * Events carry no authoritative data. Clients treat them as "something changed,
 * refetch", so a dropped event is recovered by the next fetch or the slow poll.
 */
@WebSocketGateway({
  cors: {
    origin: (origin: string | undefined, callback: (err: Error | null, ok?: boolean) => void) =>
      callback(null, originIsAllowed(origin, allowedOrigins())),
    credentials: true,
  },
})
export class EventsGateway implements OnGatewayConnection {
  private readonly logger = new Logger(EventsGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private jwt: JwtService,
    private access: AccessService,
  ) {}

  handleConnection(client: Socket) {
    const token = typeof client.handshake.auth?.token === 'string' ? client.handshake.auth.token : '';
    if (!token) return;
    try {
      const payload = this.jwt.verify<{ sub?: string }>(token);
      if (payload?.sub) client.data.userId = payload.sub;
    } catch {
      // An expired token still allows guest rooms; staff rooms will be refused.
    }
  }

  @SubscribeMessage('join:business')
  async handleJoinBusiness(@ConnectedSocket() client: Socket, @MessageBody() body: { businessId?: string }) {
    const userId = client.data.userId as string | undefined;
    const businessId = typeof body?.businessId === 'string' ? body.businessId : '';
    if (!userId || !businessId) return { status: 'rejected', reason: 'unauthenticated' };
    try {
      await this.access.requireStaff(userId, businessId);
    } catch {
      return { status: 'rejected', reason: 'forbidden' };
    }
    await client.join(`business_${businessId}`);
    return { status: 'joined' };
  }

  @SubscribeMessage('join:order')
  async handleJoinOrder(@ConnectedSocket() client: Socket, @MessageBody() body: { orderId?: string }) {
    const orderId = typeof body?.orderId === 'string' ? body.orderId : '';
    if (!/^[a-z0-9]{20,40}$/i.test(orderId)) return { status: 'rejected' };
    await client.join(`order_${orderId}`);
    return { status: 'joined' };
  }

  @SubscribeMessage('join:queue')
  async handleJoinQueue(@ConnectedSocket() client: Socket, @MessageBody() body: { queueId?: string }) {
    const queueId = typeof body?.queueId === 'string' ? body.queueId : '';
    if (!/^[a-z0-9]{20,40}$/i.test(queueId)) return { status: 'rejected' };
    await client.join(`queue_${queueId}`);
    return { status: 'joined' };
  }

  emitQueueUpdate(businessId: string, queueId: string, data: any) {
    if (!this.server) return;
    const safe = sanitizeRealtimePayload(data);
    this.server.to(`business_${businessId}`).emit('queue:updated', safe);
    this.server.to(`queue_${queueId}`).emit('queue:updated', safe);
  }

  emitOrderUpdate(businessId: string, orderId: string, data: any) {
    if (!this.server) return;
    const safe = sanitizeRealtimePayload(data);
    this.server.to(`business_${businessId}`).emit('order:updated', safe);
    this.server.to(`order_${orderId}`).emit('order:updated', safe);
  }

  emitNewOrder(businessId: string, data: any) {
    if (!this.server) return;
    this.server.to(`business_${businessId}`).emit('order:new', sanitizeRealtimePayload(data));
  }

  /** Staff-only signal (tables, inventory, alerts). Never sent to guest rooms. */
  emitBusinessEvent(businessId: string, event: 'table:updated' | 'inventory:updated' | 'alert:new', data: Record<string, unknown>) {
    if (!this.server) return;
    this.server.to(`business_${businessId}`).emit(event, sanitizeRealtimePayload(data));
  }
}
