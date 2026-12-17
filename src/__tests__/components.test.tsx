// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import FestiveDecor from '../FestiveDecor';
import SceneLayer, { type SceneRendererLike } from '../SceneLayer';

/**
 * 覆盖这个包自己新写的那层：场景图层的生命周期、主题选择。
 * 场景内部画什么由各自的 sceneSmoke 测试覆盖，这里不碰绘制。
 */

type AnyFn = (...args: unknown[]) => unknown;

/** 任何属性都当成绘制方法返回的桩 2D context，够场景跑起来即可 */
function makeContextStub(): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} };
  const store: Record<string, unknown> = {};
  const specials: Record<string, AnyFn> = {
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    measureText: () => ({ width: 24 }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getTransform: () => ({}),
  };
  return new Proxy(store, {
    get(target, prop: string) {
      if (prop in specials) return specials[prop];
      if (prop in target) return target[prop];
      return () => undefined;
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

// 告诉 React 这里是测试环境，否则每次 act() 都会告警
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  // jsdom 不实现 canvas，而 FestiveDecor 会真的 new 出场景来。
  // 给个「任何方法都能调」的桩顶上，这里不断言画了什么
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(makeContextStub());
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function render(node: React.ReactNode): void {
  act(() => root.render(node));
}

describe('SceneLayer', () => {
  function fakeRenderer(log: string[]): SceneRendererLike {
    return {
      start: () => log.push('start'),
      stop: () => log.push('stop'),
    };
  }

  it('挂载时起场景，卸载时停场景', () => {
    const log: string[] = [];
    render(<SceneLayer create={() => fakeRenderer(log)} />);
    expect(log).toEqual(['start']);

    act(() => root.render(null));
    expect(log).toEqual(['start', 'stop']);
  });

  it('重渲染不重建场景（create 每次都是新函数，不该因此重来一遍）', () => {
    const log: string[] = [];
    render(<SceneLayer create={() => fakeRenderer(log)} />);
    render(<SceneLayer create={() => fakeRenderer(log)} />);
    render(<SceneLayer create={() => fakeRenderer(log)} />);
    expect(log).toEqual(['start']);
  });

  it('画布不吃点击，也不进辅助技术的朗读', () => {
    const log: string[] = [];
    render(<SceneLayer create={() => fakeRenderer(log)} />);
    const canvas = container.querySelector('canvas')!;
    expect(canvas.style.pointerEvents).toBe('none');
    expect(canvas.style.position).toBe('fixed');
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
  });

  it('场景启动失败时只告警，不把异常抛进渲染（装饰不该带崩调用方的页面）', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => {
      render(
        <SceneLayer
          create={() => {
            throw new Error('canvas 2d context 不可用');
          }}
        />,
      );
    }).not.toThrow();
    expect(warn).toHaveBeenCalled();
    // 画布还在（空的），页面其余部分不受影响
    expect(container.querySelector('canvas')).not.toBeNull();
  });

  it('默认层级 100，可以改', () => {
    const log: string[] = [];
    render(<SceneLayer create={() => fakeRenderer(log)} />);
    expect(container.querySelector('canvas')!.style.zIndex).toBe('100');

    act(() => root.render(null));
    render(<SceneLayer create={() => fakeRenderer(log)} zIndex={5} />);
    expect(container.querySelector('canvas')!.style.zIndex).toBe('5');
  });
});

describe('FestiveDecor', () => {
  it('theme 传 null 时什么都不渲染', () => {
    render(<FestiveDecor theme={null} />);
    expect(container.innerHTML).toBe('');
  });

  it('显式指定主题时不看日期，直接挂出场景', () => {
    render(<FestiveDecor theme="christmas" />);
    expect(container.querySelector('canvas')).not.toBeNull();
  });

  it('跟随日期时，不在档期内就什么都不挂', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 1, 12));
    render(<FestiveDecor theme="auto" />);
    expect(container.innerHTML).toBe('');
    vi.useRealTimers();
  });

  it('跟随日期时，档期内会挂出场景', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 25, 12));
    render(<FestiveDecor theme="auto" />);
    expect(container.querySelector('canvas')).not.toBeNull();
    vi.useRealTimers();
  });

  it('切换主题时旧场景被卸载，不会堆出两张画布', () => {
    render(<FestiveDecor theme="christmas" />);
    expect(container.querySelectorAll('canvas')).toHaveLength(1);
    render(<FestiveDecor theme="spring_festival" />);
    expect(container.querySelectorAll('canvas')).toHaveLength(1);
  });
});
