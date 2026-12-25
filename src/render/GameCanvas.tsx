/**
 * Frostfall — Canvas 2D game renderer.
 *
 * Usage:
 *   import { GameCanvas, type GameCanvasHandle } from './render';
 *   <GameCanvas ref={canvasRef} state={state} map={map} ... />
 *   canvasRef.current?.pushEvents(engine.drainEvents(state));
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import '../styles/render.css';
import { GameRenderer } from './renderer';
import type { GameCanvasHandle, GameCanvasProps } from './types';
import type { GameEvent } from '../game/types';

export type { GameCanvasHandle, GameCanvasProps, RendererStats, PlacementCheck } from './types';

export const GameCanvas = forwardRef<GameCanvasHandle, GameCanvasProps>(function GameCanvas(props, ref) {
  const { className, style, map, ariaLabel } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const queuedRef = useRef<GameEvent[]>([]);
  const cbsRef = useRef({ onWorldClick: props.onWorldClick, onCancel: props.onCancel });
  cbsRef.current.onWorldClick = props.onWorldClick;
  cbsRef.current.onCancel = props.onCancel;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new GameRenderer(canvas, () => propsRef.current);
    rendererRef.current = renderer;
    renderer.mount();
    if (queuedRef.current.length) {
      const queued = queuedRef.current;
      queuedRef.current = [];
      renderer.pushEvents(queued);
    }
    return () => {
      renderer.destroy();
      if (rendererRef.current === renderer) rendererRef.current = null;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      pushEvents(events: GameEvent[]) {
        const r = rendererRef.current;
        if (r) r.pushEvents(events);
        else if (events && events.length) queuedRef.current.push(...events);
      },
      getCanvas() {
        return canvasRef.current;
      },
      getStats() {
        return rendererRef.current?.getStats();
      },
    }),
    [],
  );

  const handleClick = (e: ReactMouseEvent<HTMLCanvasElement>): void => {
    if (e.button !== 0) return;
    const r = rendererRef.current;
    if (!r) return;
    const p = r.clientToWorld(e.clientX, e.clientY);
    if (!p.inside) return;
    cbsRef.current.onWorldClick(p.world, p.cell);
  };

  const handleContext = (e: ReactMouseEvent<HTMLCanvasElement>): void => {
    e.preventDefault();
    cbsRef.current.onCancel();
  };

  const handleMove = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    rendererRef.current?.setHoverFromClient(e.clientX, e.clientY);
  };

  const handleLeave = (): void => {
    rendererRef.current?.clearHover();
  };

  const handleDown = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (e.pointerType !== 'mouse') rendererRef.current?.setHoverFromClient(e.clientX, e.clientY);
  };

  return (
    <div className={`ff-canvas${className ? ` ${className}` : ''}`} style={style} data-ff-canvas="">
      <canvas
        ref={canvasRef}
        className="ff-canvas__surface"
        role="img"
        aria-label={ariaLabel ?? `${map.name} battlefield — place towers, aim abilities and hold the pass`}
        data-ff-surface=""
        onClick={handleClick}
        onContextMenu={handleContext}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        onPointerDown={handleDown}
      />
    </div>
  );
});

export default GameCanvas;
