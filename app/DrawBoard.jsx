"use client";
import React, { useLayoutEffect, useRef, useState } from "react";
import rough from "roughjs/bin/rough";

const DrawBoard = () => {
  const canvasRef = useRef(null);
  const generator = rough.generator();

  const [elements, setElements] = useState([]);
  const [tool, setTool] = useState("select");
  const [action, setAction] = useState("none");
  const [selectedId, setSelectedId] = useState(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [startPan, setStartPan] = useState({ x: 0, y: 0 });

  const [undoStack, setUndoStack] = useState([[]]);
  const [redoStack, setRedoStack] = useState([]);

  // ---------------------------
  // History
  // ---------------------------
  function saveHistory(newElements) {
    setUndoStack(prev => [...prev, newElements.map(el => ({ ...el }))]);
    setRedoStack([]);
  }

  function undo() {
    if (undoStack.length <= 1) return;
    const last = undoStack[undoStack.length - 1];
    const previous = undoStack[undoStack.length - 2];
    setRedoStack(r => [...r, last]);
    setUndoStack(u => u.slice(0, -1));
    setElements(previous);
  }

  function redo() {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack(u => [...u, next]);
    setRedoStack(r => r.slice(0, -1));
    setElements(next);
  }

  function clearAll() {
    setElements([]);
    saveHistory([]);
  }

  // ---------------------------
  // Helpers
  // ---------------------------
  function getMouseCoords(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: e.clientX - rect.left - panOffset.x,
      y: e.clientY - rect.top - panOffset.y
    };
  }

  function isInsideElement(x, y, el) {
    if (el.type === "freehand") {
      return el.points.some(p => Math.abs(p.x - x) < 5 && Math.abs(p.y - y) < 5);
    }

    if (el.type === "text") {
      return (
        x >= el.x1 &&
        x <= el.x1 + 150 &&
        y >= el.y1 - 20 &&
        y <= el.y1
      );
    }

    return (
      x >= Math.min(el.x1, el.x2) &&
      x <= Math.max(el.x1, el.x2) &&
      y >= Math.min(el.y1, el.y2) &&
      y <= Math.max(el.y1, el.y2)
    );
  }

  // ---------------------------
  // Drawing
  // ---------------------------
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(panOffset.x, panOffset.y);

    const roughCanvas = rough.canvas(canvas);

    elements.forEach(el => {
      if (el.type === "line") {
        roughCanvas.draw(generator.line(el.x1, el.y1, el.x2, el.y2));
      }

      if (el.type === "rectangle") {
        roughCanvas.draw(
          generator.rectangle(
            el.x1,
            el.y1,
            el.x2 - el.x1,
            el.y2 - el.y1
          )
        );
      }

      if (el.type === "freehand") {
        ctx.beginPath();
        ctx.moveTo(el.points[0].x, el.points[0].y);
        el.points.forEach(p => ctx.lineTo(p.x, p.y));
        ctx.stroke();
      }

      if (el.type === "text") {
        ctx.font = "20px Arial";
        ctx.fillText(el.text, el.x1, el.y1);
      }

      if (selectedId === el.id) {
        ctx.strokeStyle = "blue";
        ctx.strokeRect(
          Math.min(el.x1, el.x2) - 5,
          Math.min(el.y1, el.y2) - 5,
          Math.abs(el.x2 - el.x1) + 10,
          Math.abs(el.y2 - el.y1) + 10
        );
      }
    });

    ctx.restore();
  }, [elements, panOffset, selectedId]);

  // ---------------------------
  // Mouse Events
  // ---------------------------
  function handleMouseDown(e) {
    const { x, y } = getMouseCoords(e);

    if (tool === "pan") {
      setStartPan({ x: e.clientX, y: e.clientY });
      setAction("panning");
      return;
    }

    if (tool === "select") {
      const el = elements.find(el => isInsideElement(x, y, el));
      if (!el) return;
      setSelectedId(el.id);
      setOffset({ x: x - el.x1, y: y - el.y1 });
      setAction("moving");
      return;
    }

    if (tool === "text") {
      const text = prompt("Enter text:");
      if (!text) return;
      const newEl = {
        id: Date.now(),
        type: "text",
        x1: x,
        y1: y,
        x2: x,
        y2: y,
        text
      };
      const updated = [...elements, newEl];
      setElements(updated);
      saveHistory(updated);
      return;
    }

    const id = Date.now();
    const newElement = {
      id,
      type: tool,
      x1: x,
      y1: y,
      x2: x,
      y2: y,
      points: tool === "freehand" ? [{ x, y }] : undefined
    };

    setElements(prev => [...prev, newElement]);
    setAction("drawing");
  }

  function handleMouseMove(e) {
    const { x, y } = getMouseCoords(e);

    if (action === "panning") {
      const dx = e.clientX - startPan.x;
      const dy = e.clientY - startPan.y;
      setPanOffset(prev => ({
        x: prev.x + dx,
        y: prev.y + dy
      }));
      setStartPan({ x: e.clientX, y: e.clientY });
      return;
    }

    if (action === "moving" && selectedId) {
      setElements(prev =>
        prev.map(el => {
          if (el.id !== selectedId) return el;

          const dx = x - el.x1 - offset.x;
          const dy = y - el.y1 - offset.y;

          return {
            ...el,
            x1: el.x1 + dx,
            y1: el.y1 + dy,
            x2: el.x2 + dx,
            y2: el.y2 + dy,
            points: el.points
              ? el.points.map(p => ({
                  x: p.x + dx,
                  y: p.y + dy
                }))
              : undefined
          };
        })
      );
      return;
    }

    if (action === "drawing") {
      setElements(prev => {
        const index = prev.length - 1;
        const el = prev[index];
        if (!el) return prev;

        const updated = [...prev];

        if (el.type === "freehand") {
          updated[index] = {
            ...el,
            points: [...el.points, { x, y }]
          };
        } else {
          updated[index] = {
            ...el,
            x2: x,
            y2: y
          };
        }

        return updated;
      });
    }
  }

  function handleMouseUp() {
    if (action !== "none") {
      saveHistory(elements);
    }
    setAction("none");
  }

  // ---------------------------
  // Render
  // ---------------------------
  return (
    <div>
      <div className="fixed top-4 left-4 bg-white p-4 shadow flex gap-3 z-10 flex-wrap">
        {["select","line","rectangle","freehand","text","pan"].map(t => (
          <label key={t}>
            <input
              type="radio"
              checked={tool === t}
              onChange={() => setTool(t)}
            />
            {t}
          </label>
        ))}

        <button onClick={undo}>Undo</button>
        <button onClick={redo}>Redo</button>
        <button onClick={clearAll} className="text-red-500 font-bold">
          Clear
        </button>
      </div>

      <canvas
        ref={canvasRef}
        className="w-screen h-screen border"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      />
    </div>
  );
};

export default DrawBoard;
