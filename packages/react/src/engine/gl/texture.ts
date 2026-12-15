// The part of three's CanvasTexture react-glaze relies on. One texture can be drawn by several GL contexts
// (the shared pool and direct renderers); each context uploads it when `version` changes.
export interface TextureImage {
  width: number;
  height: number;
}

class Vec2 {
  constructor(
    public x: number,
    public y: number,
  ) {}
  set(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
}

export class CanvasTexture<Image extends TextureImage = HTMLCanvasElement> {
  version = 0;
  readonly offset = new Vec2(0, 0);
  readonly repeat = new Vec2(1, 1);
  private disposers = new Set<() => void>();
  constructor(
    public image: Image,
    /** "srgb" uploads as SRGB8_ALPHA8; "none" as RGBA8 (three's NoColorSpace). */
    public colorSpace: "srgb" | "none" = "none",
  ) {
    this.needsUpdate = true;
  }
  set needsUpdate(value: boolean) {
    if (value) this.version++;
  }
  /** Called by the GL runner to release its copy when the texture is disposed. */
  onDispose(release: () => void) {
    this.disposers.add(release);
    return () => this.disposers.delete(release);
  }
  dispose() {
    for (const release of [...this.disposers]) release();
    this.disposers.clear();
  }
}
