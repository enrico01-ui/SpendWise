import "@testing-library/jest-dom/vitest";

class TestResizeObserver implements ResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}

  observe(target: Element) {
    const box = { inlineSize: 640, blockSize: 260 };
    const rect: DOMRectReadOnly = {
      x: 0,
      y: 0,
      width: 640,
      height: 260,
      top: 0,
      right: 640,
      bottom: 260,
      left: 0,
      toJSON: () => ({}),
    };
    this.callback(
      [
        {
          target,
          contentRect: rect,
          borderBoxSize: [box],
          contentBoxSize: [box],
          devicePixelContentBoxSize: [box],
        },
      ],
      this,
    );
  }

  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = TestResizeObserver;

Object.defineProperty(HTMLElement.prototype, "clientWidth", {
  configurable: true,
  get: () => 640,
});
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
  configurable: true,
  get: () => 260,
});
