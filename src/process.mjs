export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
// Five equal scroll chapters: four 5-second clips, then a 6-second finale.
export function processState(progress) {
  const p = clamp(progress, 0, 4), chapter = p * 1.25;
  const stage = Math.min(4, Math.floor(chapter));
  const videoTime = Math.min(26 - 1 / 30, chapter < 4 ? chapter * 5 : 20 + (chapter - 4) * 6);
  return { progress: p, stage, videoTime };
}
export const stages = [
  {title:'Vlastní autodoprava', description:'Proměna začíná přepravou techniky do naší provozovny.', tag:'Vlastní autodoprava'},
  {title:'Otryskání', description:'Odstranění starých nátěrů a koroze připraví povrch pro další práci.', tag:'Otryskání'},
  {title:'Oprava / Plnič / Základ', description:'Oprava povrchu, plnič a základ připravují díly na finální lakování.', tag:'Oprava / Plnič / Základ'},
  {title:'Mokré lakování', description:'Na připravený povrch navazuje finální nátěr.', tag:'Mokré lakování'},
  {title:'Hotový výsledek', description:'Dokončená povrchová úprava a technika připravená k předání.', tag:'Hotový výsledek'},
];
