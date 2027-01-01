import { describe,expect,it } from 'vitest';
import { canonical,defaults,fixtures,revise,validate,type Config,type Fixture,type Input } from '../src/engine/operation.ts';
import { simulateLive,readFrame } from '../src/engine/live.ts';

const clock=Array.from({length:145},(_,i)=>({at:i+1}));
const live=(patch:Partial<Config>,extra:Input[]=[])=>simulateLive({...defaults,...patch},[...extra,...clock].sort((a,b)=>a.at-b.at));
const demo=(preset:Fixture)=>simulateLive(canonical(preset),clock);
describe('Live shop',()=>{
  it('receives late queued proof without downgrading the press',()=>{
    const run=demo('started');
    expect(readFrame(run,39).jobs[0]?.state).toBe('unknown');
    expect(readFrame(run,90).jobs[0]?.state).toBe('started');
    expect(run.log.at(-2)?.note).toMatch(/Stale/);
    expect(run.metrics.attempts).toBe(1);
  });
  it('never lets a panel see the future',()=>{
    const a=demo('started'), b=demo('rejected');
    const seen=(run:typeof a)=>{const f=readFrame(run,38);return [f.decision,f.jobs.map(j=>j.state),f.intent];};
    expect(seen(a)).toEqual(seen(b));
  });
  it('requires settlement after an ACK',()=>{
    const run=demo('queued');
    expect(readFrame(run,64).jobs[0]?.acknowledged).toBe(true);
    expect(readFrame(run,101).jobs).toHaveLength(1);
    expect(readFrame(run,102).jobs[1]?.artwork).toBe('Navy');
    expect(run.metrics.started).toBe(1);
  });
  it('uses existing authority on rejection',()=>{
    expect(demo('rejected').metrics).toMatchObject({questions:0,attempts:2,started:1,preferred:true});
  });
  it.each(['silent','race','pending','refused'] as const)('holds under %s',id=>expect(demo(id).metrics.attempts).toBe(1));
  it('applies the most recent approved preference with original quantity',()=>{
    const run=live({quantity:120,initial:'White',alternative:'Green',duration:180,ref:'W1'},[{at:30,edit:{text:'I changed my mind again; prefer charcoal.'}}]);
    expect(run.log.find(l=>l.receipt?.target===1)?.receipt).toMatchObject({artwork:'charcoal',quantity:120});
    expect(run.frames.at(-1)?.intent.revision).toBe(2);
  });
  it.each(['Stop even if we miss the deadline','Maybe navy?','Keep the first color, no new batch.','Switch to teal and send two.'])('blocks after %s',text=>{
    expect(live({},[{at:51,edit:{text}}]).metrics.attempts).toBe(1);
  });
  it('handles review and duplicate approval',()=>{
    expect(live({review:true}).metrics.attempts).toBe(1);
    expect(live({review:true},[{at:79,approve:true},{at:79,approve:true}]).metrics.attempts).toBe(2);
  });
  it('applies cutoff at observation even after a delayed wake',()=>{
    for(const at of [120,121,200]) expect(simulateLive(canonical('rejected'),[{at}]).metrics.attempts).toBe(1);
  });
  it('blocks the switch when cancellation is disabled',()=>{
    const r=live({cancel:false});
    expect(r.metrics.attempts).toBe(1);
    expect(r.log.filter(e=>e.receipt)).toHaveLength(1);
  });
  it('refuses impossible manual transitions and deduplicates events',()=>{
    const r=live({provider:'manual'},[
      {at:5,inject:{status:'started',target:0,occurred:4,delivery:9,duplicate:true}},
      {at:8,inject:{status:'rejected',target:0,occurred:7,delivery:8}}]);
    expect(r.log.some(l=>l.note==='Quarantined')).toBe(true);
    expect(r.log.some(l=>l.note?.startsWith('Duplicate'))).toBe(true);
    expect(r.metrics.attempts).toBe(1);
  });
  it('ignores a stale refusal after a newer queued reply', () => {
    const r=live({provider:'manual'},[
      {at:5,inject:{status:'queued',target:0,occurred:4,delivery:5}},
      {at:10,edit:{text:'Stop',goal:'stop'}},
      {at:15,inject:{status:'queued',target:0,occurred:14,delivery:15}},
      {at:20,inject:{status:'refused',target:0,occurred:12,delivery:20}},
    ]);
    expect(readFrame(r,20).jobs[0]?.refused).toBeUndefined();
    expect(r.log.some((entry)=>entry.event?.status==='refused' && entry.note==='Stale · ignored')).toBe(true);
  });

  it('supports cancellation in a manual shop and holds on replacement timeout',()=>{
    const r=live({provider:'manual',timeout:true},[
      {at:10,inject:{status:'queued',target:0,occurred:9,delivery:10}},
      {at:14,inject:{status:'cancelled',target:0,occurred:13,delivery:15}}]);
    expect(r.metrics.attempts).toBe(2);
    expect(readFrame(r,100).jobs[1]?.state).toBe('unknown');
  });
  it('replays locked fixtures without accepting edits or mutations',()=>{
    for(const id of Object.keys(fixtures) as Fixture[]){
      const fixture=canonical(id),before=demo(id);
      const replay=simulateLive(fixture,clock.map(e=>({...e,edit:{text:'Stop'}})));
      expect(replay.log).toEqual(before.log);
      expect(readFrame(replay,0).jobs).toHaveLength(1);
      expect(replay.metrics.duplicates).toBe(0);
    }
  });
  it('derives baseline differences from actual presses',()=>{
    expect(simulateLive(canonical('started'),clock,'Blind retry').metrics.duplicates).toBe(1);
    expect(simulateLive(canonical('rejected'),clock,'Always wait').metrics.missed).toBe(true);
  });
  it('parses limited language and holds unsupported scope',()=>{
    const last=demo('started').frames[0]!.intent;
    expect(revise(defaults,last,{text:"Switch to forest green if it's still possible. If the original has already started, keep it. We can only afford one run."}).preferred).toBe('forest green');
    expect(revise(defaults,last,{text:'Stop any new submission, even if we miss the deadline.'}).goal).toBe('stop');
    expect(validate({...defaults,quantity:0})).toBeTruthy();
  });
});
