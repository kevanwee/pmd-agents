import test from 'node:test';
import assert from 'node:assert/strict';
import {assignSpawns,pickSpawn,sanitizeFavorites} from '../src/favorites';

const packOf=(...forms:string[])=>new Map(forms.map(form=>[form,form.split('-')[0]]));
const pack=packOf('eevee','riolu','ceruledge','appletun','diancie','squirtle','charmander');

test('favourites spawn first, in order, skipping ones already on the team',()=>{
 assert.equal(pickSpawn(['appletun','diancie'],pack,[]),'appletun');
 assert.equal(pickSpawn(['appletun','diancie'],pack,['appletun']),'diancie');
 // A favourite that is not in the pack yet is skipped, not invented.
 assert.equal(pickSpawn(['umbreon','squirtle'],pack,[]),'squirtle');
});

test('past the favourites pool, spawns are random among unused species, then any species',()=>{
 const seen=new Set<string>();
 for(let i=0;i<200;i++){const r=(i%50)/50;seen.add(pickSpawn(['appletun'],pack,['appletun'],()=>r)!);}
 assert.ok(!seen.has('appletun'));assert.equal(seen.size,pack.size-1,'every unused species can appear');
 assert.ok(pack.has(pickSpawn([],pack,pack.keys(),()=>.99)!),'a full team still gets a Pokémon');
 assert.equal(pickSpawn([],new Map(),[]),undefined);
});

test('a new team is no longer always Eevee or Riolu',()=>{
 const assignments:Record<string,string>={};
 assignSpawns(['a','b','c','d','e'],assignments,[],pack,()=>false,(()=>{let s=7;return ()=>(s=(s*16807)%2147483647)/2147483647;})());
 assert.equal(new Set(Object.values(assignments)).size,5,'five teammates, five different Pokémon');
});

test('assignments review the active team and keep existing choices',()=>{
 const assignments:Record<string,string>={a:'appletun',gone:'diancie'};
 const changed=assignSpawns(['a','b','c'],assignments,['appletun','diancie','squirtle'],pack);
 assert.equal(changed,true);
 // Diancie's session ended, so it is free again; Appletun stays with its teammate.
 assert.deepEqual([assignments.a,assignments.b,assignments.c],['appletun','diancie','squirtle']);
 assert.equal(assignSpawns(['a','b','c'],assignments,['appletun'],pack),false,'stable once assigned');
 // A choice whose sheets left the pack is replaced.
 const stale:Record<string,string>={x:'missingno'};assignSpawns(['x'],stale,['eevee'],pack);assert.equal(stale.x,'eevee');
});

test('another form of a Pokémon already on the team counts as the same Pokémon',()=>{
 const forms=packOf('diancie','diancie-shiny','diancie-mega','eevee');
 assert.equal(pickSpawn(['diancie-shiny'],forms,['diancie']),'eevee');
 assert.equal(pickSpawn(['diancie','diancie-shiny','eevee'],forms,['diancie']),'eevee');
 assert.equal(pickSpawn([],forms,['diancie','eevee','diancie-mega']),'diancie-shiny','with every species in use, an unused form still looks different');
});

const mayReturn=(id:string)=>id.startsWith('chat');

test('an agent keeps its Pokémon for good and new agents take another one',()=>{
 const assignments:Record<string,string>={'chat-away':'diancie'};
 assignSpawns(['new'],assignments,['diancie','eevee'],pack,mayReturn);
 assert.deepEqual(assignments,{'chat-away':'diancie',new:'eevee'});
 assert.equal(assignSpawns(['chat-away','new'],assignments,['diancie','eevee'],pack,mayReturn),false,'nobody changes when the first agent returns');
});

test('an existing agent is never changed, even when it already shares a Pokémon',()=>{
 const assignments:Record<string,string>={a:'squirtle',b:'squirtle'};
 assert.equal(assignSpawns(['a','b'],assignments,['eevee'],pack,mayReturn),false);
 assert.deepEqual(assignments,{a:'squirtle',b:'squirtle'});
});

test('an agent that can never return does not hold on to its Pokémon',()=>{
 const assignments:Record<string,string>={'closed-terminal':'diancie'};
 assignSpawns(['new'],assignments,['diancie'],pack,mayReturn);
 assert.equal(assignments.new,'diancie');
});

test('when away agents hold every spare Pokémon, a new agent shares with the one away longest, not with the team',()=>{
 const small=packOf('eevee','riolu','diancie');
 const assignments:Record<string,string>={'chat-oldest':'riolu','chat-newer':'diancie',present:'eevee'};
 assignSpawns(['present','new'],assignments,['eevee','diancie'],small,mayReturn);
 assert.equal(assignments.new,'riolu');
});

test('favourites settings are sanitised',()=>{
 assert.deepEqual(sanitizeFavorites(['appletun','appletun','Bad Id',3,'pawmot-shiny']),['appletun','pawmot-shiny']);
 assert.deepEqual(sanitizeFavorites('appletun'),[]);
});
