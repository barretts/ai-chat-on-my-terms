import type { Socket } from "node:net";
import type { WebSocket } from "ws";

type Destination = Pick<WebSocket, "_socket" | "bufferedAmount">;

export class RelayBackpressure {
  private readonly paused = new Map<
    Socket,
    { destination: Destination; resume: () => void }
  >();

  constructor(private readonly highWaterBytes: number) {}

  pauseIfNeeded(source: Socket, destination: Destination): boolean {
    const target = destination._socket;
    if (
      destination.bufferedAmount < this.highWaterBytes ||
      source.destroyed ||
      target.destroyed ||
      this.paused.has(source)
    ) {
      return false;
    }

    const keepPaused = () => source.pause();
    const onDrain = () => this.checkDrain(source, destination);
    const cleanup = () => {
      this.paused.delete(source);
      source.off("resume", keepPaused);
      source.off("close", cleanup);
      target.off("drain", onDrain);
      target.off("close", resume);
    };
    const resume = () => {
      cleanup();
      if (!source.destroyed) source.resume();
    };
    this.paused.set(source, { destination, resume });
    source.pause();
    // ws 7 can resume the raw socket when its incoming frame parser drains.
    source.on("resume", keepPaused);
    source.once("close", cleanup);
    target.on("drain", onDrain);
    target.once("close", resume);
    return true;
  }

  checkDrain(source: Socket, destination: Destination): void {
    const paused = this.paused.get(source);
    if (
      paused?.destination === destination &&
      destination.bufferedAmount < this.highWaterBytes
    ) {
      paused.resume();
    }
  }
}
