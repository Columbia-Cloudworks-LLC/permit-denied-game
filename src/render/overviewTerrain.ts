import { Container, Matrix, RenderTexture, Sprite, type Renderer } from 'pixi.js';

// The overview camera stays fixed. Rasterize the exact same terrain mesh at
// the device's pixel density. Animated glints remain on top in painter order.
export class OverviewTerrain {
  private plate?: Sprite;
  private key = '';
  private readonly stage = new Container();
  private readonly overlay = new Container();

  clear(source: Container) {
    if (!this.plate) return;
    this.plate.destroy({ texture: true, textureSource: true });
    this.plate = undefined;
    for (const glint of this.overlay.removeChildren()) source.addChild(glint);
    this.overlay.removeFromParent();
    source.renderable = true;
  }

  draw(renderer: Renderer, source: Container, glints: Container[], zoom: number,
       left: number, top: number, dirty: boolean) {
    const {width, height, resolution} = renderer;
    const key = [width,height,resolution,zoom,left,top].join('/');
    if (this.plate && this.key === key && !dirty) return;
    this.clear(source);
    if (!source.visible || !width || !height || width*height*resolution*resolution > 10000000) return;
    this.key = key;
    const parent = source.parent!;
    const at = parent.getChildIndex(source);
    for (const glint of glints) this.overlay.addChild(glint);
    const target = RenderTexture.create({width,height,resolution,antialias:false,scaleMode:'nearest'});
    // Detach while drawing so the scene tint is applied only once, to the sprite.
    this.stage.addChild(source);
    try {
      renderer.render({container:this.stage, target, transform:new Matrix(zoom,0,0,zoom,left,top), clearColor:[0,0,0,0]});
    } finally {
      parent.addChildAt(source,at);
    }
    const plate = this.plate = new Sprite(target);
    plate.scale.set(1/zoom);
    plate.position.set(-left/zoom, -top/zoom);
    parent.addChildAt(plate,at+1);
    parent.addChildAt(this.overlay,at+2);
    source.renderable = false;
  }
}
