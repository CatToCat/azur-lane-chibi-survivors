// In-memory stand-in for PeerJS used by tools/net-smoke.ts.
type Handler = (...a: unknown[]) => void;

class Emitter {
  private h = new Map<string, Handler[]>();
  on(ev: string, fn: Handler) {
    (this.h.get(ev) ?? this.h.set(ev, []).get(ev)!).push(fn);
    return this;
  }
  emit(ev: string, ...a: unknown[]) {
    for (const fn of this.h.get(ev) ?? []) fn(...a);
  }
}

const broker = new Map<string, FakePeer>();
let auto = 0;
const later = (fn: () => void) => setTimeout(fn, 1);

export class FakeConn extends Emitter {
  open = false;
  other!: FakeConn;
  dataChannel = { bufferedAmount: 0 };
  constructor(public peer: string, public label: string, public serialization: string) {
    super();
  }
  send(d: unknown) {
    if (!this.open) return;
    const copy = d instanceof ArrayBuffer ? d.slice(0) : this.serialization === 'json' ? JSON.parse(JSON.stringify(d)) : d;
    later(() => this.other.emit('data', copy));
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.other.open = false;
    later(() => {
      this.emit('close');
      this.other.emit('close');
    });
  }
}

export class FakePeer extends Emitter {
  id: string;
  open = false;
  disconnected = false;
  conns: FakeConn[] = [];
  constructor(id?: string | object) {
    super();
    this.id = typeof id === 'string' ? id : `anon-${++auto}`;
    later(() => {
      if (broker.has(this.id)) return this.emit('error', { type: 'unavailable-id' });
      broker.set(this.id, this);
      this.open = true;
      this.emit('open', this.id);
    });
  }
  connect(target: string, opts: { label: string; serialization: string }) {
    const mine = new FakeConn(target, opts.label, opts.serialization);
    later(() => {
      const t = broker.get(target);
      if (!t) return this.emit('error', { type: 'peer-unavailable' });
      const theirs = new FakeConn(this.id, opts.label, opts.serialization);
      mine.other = theirs;
      theirs.other = mine;
      this.conns.push(mine);
      t.conns.push(theirs);
      t.emit('connection', theirs);
      later(() => {
        mine.open = theirs.open = true;
        theirs.emit('open');
        mine.emit('open');
      });
    });
    return mine;
  }
  reconnect() {}
  destroy() {
    broker.delete(this.id);
    for (const c of this.conns) c.close();
  }
}

export default FakePeer;
export type DataConnection = FakeConn;
