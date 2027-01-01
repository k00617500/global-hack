import type { Config, Envelope, Status } from './operation.ts';

// This object belongs to the simulator. The planner only receives delivered observations.
export function createShop(c: Config) {
  const pending: (Envelope & {serial:number})[] = [];
  const truth: Envelope[] = [];
  let serial = 0;
  function schedule(e: Envelope) {
    if (!e.drop) pending.push({...e,serial:++serial});
    if (e.duplicate && !e.drop) pending.push({...e,serial:++serial,delivery:e.delivery+1});
    pending.sort((a,b) => a.delivery-b.delivery || a.serial-b.serial);
    if (['queued','started','cancelled','rejected'].includes(e.status)) truth.push(e);
  }
  function report(target:number,status:Status,occurred:number,delivery=occurred,drop=false,duplicate=false) {
    schedule({target,status,occurred,delivery,drop,duplicate});
  }
  function submit(target:number, at:number) {
    if (target) {
      // A hand-run press reports its own replacements too.
      if (c.provider==='manual') return;
      report(target,'queued',at,at+2,c.timeout);
      report(target,'started',at+9,at+11,c.timeout);
      return;
    }
    report(0,'index',-10,16);
    if (c.provider==='manual') return;
    if (c.provider==='silent') {
      report(0,'queued',0,0,true);
      report(0,'started',c.duration-1,c.duration-1,true);
      return;
    }
    const status = c.provider==='normal' ? 'queued' : c.provider;
    const atShop = c.provider==='normal' ? 0 : c.occurrence;
    if (status !== 'rejected') report(0,'queued',0,0,true);
    report(0,status,atShop,atShop+c.delay,false,c.duplicate);
    if (c.stale && status!=='rejected') report(0,'queued',Math.min(atShop,12),Math.max(90,atShop+c.delay+1));
    if (status==='queued') {
      const presses = Math.max(atShop+1,c.duration-10);
      report(0,'started',presses,presses+2,c.preset==='queued' || c.outcome==='silent');
    }
  }
  function state(target:number, at:number) {
    return truth.filter(e=>e.target===target && e.occurred<=at).sort((a,b)=>a.occurred-b.occurred).at(-1)?.status;
  }
  function cancel(target:number,at:number) {
    if (c.provider==='manual') return;
    if (c.provider==='silent' || (c.provider==='rejected' && target===0)) return;
    report(target,'ack',at,at+c.ack);
    if (state(target,at)==='started' || c.outcome==='refused') {
      report(target,'refused',at,at+c.final);
      return;
    }
    const transition = c.outcome==='started' ? 'started' : 'cancelled';
    const occurred = at+1;
    const earlier = state(target,occurred);
    if (earlier==='started' || earlier==='rejected') {
      report(target,'refused',occurred,at+c.final);
      return;
    }
    // Remove planned provider transitions that cannot happen after settlement.
    for (const list of [truth,pending]) {
      for (let i=list.length-1; i>=0; i--) {
        const event = list[i]!;
        if (event.target===target && event.occurred>=occurred && ['queued','started'].includes(event.status)) list.splice(i,1);
      }
    }
    report(target,transition,occurred,Math.max(occurred,at+c.final),c.outcome==='silent');
  }
  function inject(e:Envelope,now:number,sent:number|undefined,cancelAt:number|undefined) {
    if (sent===undefined || !Number.isInteger(e.target) || !Number.isFinite(e.occurred) || !Number.isFinite(e.delivery) ||
        e.occurred<sent || e.delivery<Math.max(e.occurred,now) || (c.provider!=='manual' && e.delivery>c.duration+120) ||
        !['queued','started','rejected','cancelled','ack','refused','timeout','index'].includes(e.status)) return 'Invalid target or timing.';
    if (['ack','cancelled','refused'].includes(e.status) && (cancelAt===undefined || e.occurred<cancelAt)) return 'No matching cancellation request.';
    if (['queued','started','cancelled','rejected'].includes(e.status)) {
      const known = truth.filter(t=>t.target===e.target);
      if (known.some(t=> t.status!==e.status && !(
        (t.status==='queued' && e.status!=='rejected' && t.occurred<e.occurred) ||
        (e.status==='queued' && t.status!=='rejected' && e.occurred<t.occurred)
      ))) return 'Impossible transition. Use Manual shop for an unscripted history.';
      if (e.status!=='queued' && known.some(t=>t.status===e.status && t.occurred!==e.occurred)) return 'Terminal event time already fixed.';
    }
    schedule(e);
    return '';
  }
  return {submit,cancel,inject,state,pending};
}
