import assert from 'node:assert/strict';
import {simulate,periodWindow,periodStats} from './eps-policy-simulator.mjs';
const make=(id,n)=>({id,name:id,groupKey:id,groupName:id,headcounts:Array(12).fill(n),eligible:Array(12).fill(n)});
const config={rate:20,denominator:'good',scope:'unit',small:'pending'};
const quarters=['q1','q2','q3','q4'];
for(const n of [2,7,10,12]){
 const strict=simulate([make('test',n)],{...config,method:'monthly'});
 const carry=simulate([make('test',n)],{...config,method:'carry'});
 assert.equal(periodStats(strict,'year').slots,Math.floor(n/6)*12);
 assert.equal(periodStats(carry,'year').slots,Math.floor(n*12/6));
 assert.equal(quarters.reduce((sum,q)=>sum+periodStats(carry,q).slots,0),carry.annual);
 for(const q of quarters){const w=periodWindow(q);assert.equal(w.indices.length,3);assert.equal(periodStats(carry,q).slots,w.indices.reduce((sum,i)=>sum+carry.months[i].slots,0));}
}
const s=simulate([make('Tổ 7',7)],{...config,method:'monthly'});
const c=simulate([make('Tổ 7',7)],{...config,method:'carry'});
assert.deepEqual(quarters.map(q=>periodStats(s,q).slots),[3,3,3,3]);
assert.deepEqual(quarters.map(q=>periodStats(c,q).slots),[3,4,3,4]);
assert.equal(c.groups[0].months[3].prior,60);
assert.equal(c.groups[0].months[5].slots,2);
assert.equal(c.groups[0].months[5].remainder,0);
const pht=simulate([make('PHT',2)],{...config,method:'carry'});
assert.deepEqual(quarters.map(q=>periodStats(pht,q).slots),[1,1,1,1]);
assert.throws(()=>periodWindow('q5'));
assert.throws(()=>periodWindow('12'));
assert.equal(periodStats(c,'5').slots,2);
console.log('PASS: Q1–Q4 projections, continuous carry across quarters, strict vs carry 7 people, 2 PHT, monthly/year totals and invalid period.');
