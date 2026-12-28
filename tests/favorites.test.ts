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
 assignSpawns(['a','b','c','d','e'],assignments,[],pack,new Set(),(()=>{let s=7;return ()=>(s=(s*16807)%2147483647)/2147483647;})());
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

test('a returning teammate changes when its Pokémon was taken while it was away',()=>{
 const assignments:Record<string,string>={returning:'diancie',present:'diancie'};
 assignSpawns(['returning','present'],assignments,['eevee'],pack,new Set(['present']));
 assert.deepEqual(assignments,{returning:'eevee',present:'diancie'});
});

test('duplicates saved by an earlier session are separated on the next start',()=>{
 const assignments:Record<string,string>={a:'squirtle',b:'squirtle',c:'squirtle'};
 assignSpawns(['a','b','c'],assignments,['eevee','riolu'],pack);
 assert.deepEqual(assignments,{a:'squirtle',b:'eevee',c:'riolu'});
});

test('a duplicate the user chose is kept',()=>{
 const assignments:Record<string,string>={a:'squirtle',b:'squirtle'};
 assert.equal(assignSpawns(['a','b'],assignments,['eevee'],pack,new Set(['a','b'])),false);
 assert.deepEqual(assignments,{a:'squirtle',b:'squirtle'});
});

test('favourites settings are sanitised',()=>{
 assert.deepEqual(sanitizeFavorites(['appletun','appletun','Bad Id',3,'pawmot-shiny']),['appletun','pawmot-shiny']);
 assert.deepEqual(sanitizeFavorites('appletun'),[]);
});
