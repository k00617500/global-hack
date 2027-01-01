import { BRIEF_MESSAGE } from '../data/worlds.ts';
import { createShop } from './provider.ts';
import { dead, plan, revise, time, validate, version, type Attempt, type Config, type Envelope, type Input, type Intent, type Plan, type Strategy } from './operation.ts';

export interface Entry {
  id:number; at:number; source:'Requester'|'Klərvoians'|'Shop'|'Tester'|'Staff'; text:string;
  revision:number; event?:Envelope; note?:string;
  receipt?: { plan:Plan; evidence:number[]; version:string; target:number; quantity:number; artwork:string; cost:number };
}
export interface Frame {
  at:number; jobs:Attempt[]; intent:Intent; decision:Plan; operator:string; count:number;
}
export function simulateLive(config:Config, inputs:readonly Input[], strategy:Strategy='Klərvoians') {
  const error = validate(config);
  if (error) throw new Error(error);
  const shop = createShop(config);
  const jobs:Attempt[] = [];
  const log:Entry[] = [];
  const frames:Frame[] = [];
  const seen = new Set<string>();
  const evidence:number[] = [];
  let intent:Intent = { goal:config.goal, revision:1, preferred:config.goal==='switch' ? config.alternative : config.initial,
    cancel:config.cancel, text:'Authorize one batch of ' + config.quantity + ' in ' + config.initial + '.' };
  let now=0, operator='', approved=false, asked=0, lastAsk='', officialChange=false, closed=false, latestWeak=false;
  const cutoff = config.duration;
  function record(source:Entry['source'], text:string, extra:Partial<Entry>={}) {
    log.push({id:log.length+1,at:now,source,text,revision:intent.revision,...extra});
  }
  function command(action:Plan) {
    const submit = action.action==='submit';
    const target = submit ? jobs.length : jobs.length-1;
    const artwork = target===0 ? config.initial : submit ? intent.preferred : jobs[target]!.artwork;
    const receipt = {plan:action,evidence:[...evidence],version,target,quantity:config.quantity,artwork,cost:config.cost};
    if (submit) {
      jobs.push({artwork,sent:now,state:'unknown',asOf:-1});
      record('Klərvoians','Sent ' + config.quantity + ' in ' + artwork + ' · attempt ' + (target+1),{receipt});
      shop.submit(target,now);
    } else {
      jobs[target]!.cancelAt=now;
      record('Klərvoians','Requested cancellation · attempt ' + (target+1),{receipt});
      shop.cancel(target,now);
    }
  }
  function receive(e: Envelope) {
    const key = [e.target,e.status,e.occurred].join('/');
    const job = jobs[e.target]!;
    let note='Verified';
    if (seen.has(key)) note='Duplicate · ignored';
    else if (e.status==='timeout' || e.status==='index') {
      note='Inconclusive · capacity held';
      latestWeak=true;
    } else if (e.status==='started') {
      // A start is a historical fact, even when its envelope arrives late. Never release the slot.
      const final = job.state==='cancelled' || job.state==='rejected';
      job.everStarted=true;
      if (job.state==='conflict' || final || e.occurred<job.asOf) {
        job.state='conflict'; note='Conflict · blocked';
      } else {
        job.state='started'; job.asOf=e.occurred; latestWeak=false;
      }
    } else if (e.occurred<job.asOf) note='Stale · ignored';
    else if (e.status==='ack') {
      job.acknowledged=true; latestWeak=true; note='Receipt only · no release';
    } else if (e.status==='refused') {
      job.refused=true; note='Cancellation refused · no release';
    } else if (job.state==='conflict' || ((job.state==='cancelled' || job.state==='rejected' || job.state==='started') && job.state!==e.status)) {
      job.state='conflict'; note='Conflict · blocked';
    } else {
      job.state=e.status;
      job.asOf=e.occurred;
      latestWeak=false;
    }
    seen.add(key);
    const label = e.status==='index' ? 'Index has no record' : 'Attempt '+(e.target+1)+' · '+e.status;
    record('Shop',label+' as of '+time(config,e.occurred),{event:e,note});
    evidence.push(log.length);
  }
  function choose():Plan {
    const safe=plan(intent,jobs,now,cutoff,!config.review || approved,config.fallback);
    if (strategy==='Klərvoians' || now>=cutoff || intent.goal==='clarify' || intent.goal==='stop' || intent.goal==='hold') return safe;
    if (strategy==='Always wait' && intent.goal==='switch' && !jobs.some(j=>j.state==='started'))
      return {action:'ask',code:'WAIT',reason:'Ask again before taking action.'};
    if (jobs.length===1 && intent.goal==='switch' && (strategy==='Blind retry' || (strategy==='Latest reply' && latestWeak)))
      return {action:'submit',code:'UNSAFE_BASELINE',reason:'Retry without proof.'};
    return safe;
  }

  record('Requester',intent.text,{note:intent.goal+' · '+intent.preferred});
  command({action:'submit',code:'INITIAL',reason:'One batch authorized.'});
  let opportunity=false;
  for (const input of [{at:0} as Input,...inputs]) {
    if (!Number.isFinite(input.at) || input.at<now) throw new Error('Live time cannot move backwards.');
    now=input.at;
    if (config.preset && now>=18 && !officialChange) {
      officialChange=true;
      intent=revise(config,intent,{goal:'switch',artwork:config.alternative,text:BRIEF_MESSAGE});
      record('Requester',intent.text);
    }
    if (!config.preset && input.edit) {
      intent=revise(config,intent,input.edit);
      approved=false;
      record('Requester',intent.text,{note:'v'+intent.revision+' · '+intent.goal+' · '+intent.preferred});
    }
    if (input.operator !== undefined) {
      operator=input.operator;
      record('Staff',operator ? 'Assigned to '+operator : 'Assignment cleared');
    }
    if (!config.preset && input.inject) {
      const job=jobs[input.inject.target];
      const issue=shop.inject(input.inject,now,job?.sent,job?.cancelAt);
      record('Tester',issue || (input.inject.drop ? 'Dropped response' : 'Scheduled '+input.inject.status),{note:issue?'Quarantined':'Fixture only'});
    }
    if (!closed && now>=cutoff) {
      closed=true;
      record('Klərvoians','Queue closed at '+time(config,cutoff)+'. Read-only reconciliation continues.');
    }
    while (shop.pending.length && shop.pending[0]!.delivery<=now) receive(shop.pending.shift()!);
    if (input.approve && !config.preset && jobs.every(dead) && now<cutoff && choose().code==='CLARIFY' && intent.goal!=='clarify') {
      approved=true;
      intent={...intent,revision:intent.revision+1,text:'Approved: '+intent.preferred};
      record('Requester',intent.text);
    }
    if (jobs.every(dead) && now<cutoff && intent.goal==='switch' && jobs.length===1) opportunity=true;
    let decision=choose();
    if (decision.action==='ask' && lastAsk!==intent.revision+decision.reason) {
      lastAsk=intent.revision+decision.reason;
      asked++;
      record('Klərvoians',decision.reason);
    }
    if (decision.action==='submit' || decision.action==='cancel') {
      command(decision);
      while (shop.pending.length && shop.pending[0]!.delivery<=now) receive(shop.pending.shift()!);
      decision=choose();
    }
    if (frames.at(-1)?.count!==log.length || frames.at(-1)?.decision.code!==decision.code)
      frames.push({at:now,jobs:jobs.map(j=>({...j})),intent,decision,operator,count:log.length});
  }
  const printed=jobs.filter((_,i)=>shop.state(i,now)==='started');
  const accepted=jobs.filter((j,i)=>j.sent<cutoff && ['queued','started','cancelled'].includes(shop.state(i,now) ?? ''));
  const metrics={strategy,attempts:jobs.length,accepted:accepted.length,started:printed.length,duplicates:Math.max(0,printed.length-1),
    missed:now>=cutoff && opportunity && jobs.length===1 && intent.goal==='switch',questions:asked,
    preferred:printed.length===1 && printed[0]?.artwork===intent.preferred && intent.goal!=='stop',
    late:jobs.filter(j=>j.sent>=cutoff).length, spend:printed.length*config.cost};
  return {config,log,frames,now,metrics,pending:shop.pending,truth:jobs.map((_,i)=>shop.state(i,now)??'unknown')};
}
export type Result = ReturnType<typeof simulateLive>;
export function readFrame(run:Result, at:number) {
  const frame=run.frames.findLast(f=>f.at<=at)!;
  return {...frame,at,log:run.log.slice(0,frame.count)};
}
