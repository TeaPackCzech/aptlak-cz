export interface SceneController { update(progress:number,hero:boolean,time:number,reduced:boolean):void; render():void; resize():void; dispose():void; stats():Record<string,unknown>; }
export function createScene(canvas:HTMLCanvasElement):Promise<SceneController>;
