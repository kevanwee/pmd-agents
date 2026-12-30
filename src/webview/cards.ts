export interface Card {id:string;name:string;client:string;portrait?:string;status:string;workspace?:string;place:'base'|'dungeon';mark:''|'!'|'?';followed:boolean}
export interface CardActions {pick(id:string):void;auto():void}
const element=(tag:string,className:string)=>{const el=document.createElement(tag);el.className=className;return el;};
function blank(id:string,pick:(id:string)=>void){
 const card=element('button','card') as HTMLButtonElement,text=element('span','card-text');
 card.dataset.id=id;card.dataset.focusKey='card:'+id;card.onclick=()=>pick(id);
 text.append(element('strong',''),element('span','card-status'),element('span','card-place'));card.append(element('img','card-portrait'),text,element('span','card-mark'));
 return card;
}
export function renderCards(root:HTMLElement,cards:Card[],automatic:boolean,actions:CardActions){
 if(!root.firstChild){
  const auto=element('button','cards-auto') as HTMLButtonElement;auto.textContent='Auto';auto.title='Let the camera choose: whoever needs you, then whoever acted last';auto.onclick=()=>actions.auto();
  root.append(auto,element('div','cards'));
 }
 root.querySelector('.cards-auto')!.setAttribute('aria-pressed',String(automatic));
 const list=root.querySelector<HTMLElement>('.cards')!,focused=(document.activeElement as HTMLElement|null)?.dataset?.focusKey,{scrollTop,scrollLeft}=list;
 list.classList.toggle('with-places',cards.some(({workspace})=>workspace));
 const existing=new Map([...list.children].map(child=>[(child as HTMLElement).dataset.id!,child as HTMLButtonElement]));
 const wanted=cards.map(card=>{
  const button=existing.get(card.id)??blank(card.id,actions.pick),portrait=button.querySelector('img')!;
  portrait.alt='';portrait.hidden=!card.portrait;if(card.portrait&&portrait.getAttribute('src')!==card.portrait)portrait.src=card.portrait;
  button.querySelector('strong')!.textContent=card.name;button.querySelector('.card-status')!.textContent=card.status;button.querySelector('.card-place')!.textContent=card.workspace??'';button.title=card.workspace??'';button.querySelector('.card-mark')!.textContent=card.mark;
  button.className='card'+(card.mark?' alarmed':'')+(card.mark==='?'?' asking':'')+(card.place==='base'?' resting':'');
  button.setAttribute('aria-pressed',String(card.followed));button.setAttribute('aria-label',[card.name,card.client,card.status,card.workspace].filter(Boolean).join(', ')+(card.mark?', needs you':''));
  return button;
 });
 if(wanted.length===list.children.length&&wanted.every((button,n)=>button===list.children[n]))return;
 list.replaceChildren(...wanted);list.scrollTop=scrollTop;list.scrollLeft=scrollLeft;
 if(focused?.startsWith('card:'))wanted.find(button=>button.dataset.focusKey===focused)?.focus({preventScroll:true});
}
