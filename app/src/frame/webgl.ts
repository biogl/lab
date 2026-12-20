// A WebGL canvas forgets its picture once the browser has shown it, so a share image taken a moment
// later would be empty. Asked before the component loads, every WebGL canvas keeps its picture.
export function keepWebglPicture(): void {
  const real = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, options?: object) => unknown;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
    return real.call(this, type, type.includes("webgl") ? { ...options, preserveDrawingBuffer: true } : options);
  } as typeof HTMLCanvasElement.prototype.getContext;
}
