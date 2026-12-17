import React, { useEffect, useRef } from 'react';

export default function NeuralBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;

    const resize = () => {
      const parent = canvas.parentElement;
      canvas.width = parent ? parent.clientWidth : window.innerWidth;
      canvas.height = parent ? parent.clientHeight : window.innerHeight;
    };
    resize();

    // Build an isometric lattice matching the folder-cube circuit geometry
    let nodes = [];
    let edges = [];

    const buildIsometricGrid = () => {
      nodes = [];
      edges = [];
      const spacing = 85;
      const isoX = spacing * Math.cos(Math.PI / 6); // 30-degree isometric angle
      const isoY = spacing * Math.sin(Math.PI / 6);

      const cols = Math.ceil(canvas.width / isoX) + 4;
      const rows = Math.ceil(canvas.height / spacing) + 4;
      const grid = {};

      for (let c = -2; c < cols; c++) {
        for (let r = -2; r < rows; r++) {
          // Leave occasional gaps so it looks like organic PCB / neural traces
          if ((c * 7 + r * 13) % 5 === 0) continue;

          const x = c * isoX;
          const y = r * spacing + (c % 2 === 0 ? 0 : isoY);
          const node = {
            id: `${c},${r}`,
            x,
            y,
            glow: 0,
            radius: (c + r) % 3 === 0 ? 2.6 : 1.7,
          };
          nodes.push(node);
          grid[node.id] = node;
        }
      }

      // Connect neighbors along isometric axes (vertical + 30-deg diagonals)
      for (let c = -2; c < cols; c++) {
        for (let r = -2; r < rows; r++) {
          const curr = grid[`${c},${r}`];
          if (!curr) continue;

          const neighborCoords =
            c % 2 === 0
              ? [`${c},${r + 1}`, `${c + 1},${r}`, `${c + 1},${r - 1}`]
              : [`${c},${r + 1}`, `${c + 1},${r}`, `${c + 1},${r + 1}`];

          for (const key of neighborCoords) {
            const target = grid[key];
            if (target && Math.random() > 0.22) {
              edges.push({ from: curr, to: target });
            }
          }
        }
      }
    };

    buildIsometricGrid();
    const handleResize = () => {
      resize();
      buildIsometricGrid();
    };
    window.addEventListener('resize', handleResize);

    // Neuron fire pulses traveling along isometric wires
    const pulses = [];

    // Translucent magnifying glass that chases active neuron fires
    const lens = {
      x: canvas.width * 0.65,
      y: canvas.height * 0.45,
      targetX: canvas.width * 0.65,
      targetY: canvas.height * 0.45,
      radius: 38,
    };

    const drawCircuitLayer = (isMagnified) => {
      // Draw isometric circuit wires
      ctx.lineWidth = isMagnified ? 1.8 : 1;
      for (const e of edges) {
        ctx.strokeStyle = isMagnified
          ? 'rgba(45, 212, 191, 0.34)'
          : 'rgba(56, 189, 248, 0.09)';
        ctx.beginPath();
        ctx.moveTo(e.from.x, e.from.y);
        ctx.lineTo(e.to.x, e.to.y);
        ctx.stroke();
      }

      // Draw nodes
      for (const n of nodes) {
        const boost = n.glow;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + (isMagnified ? 1.1 : 0) + boost * 1.5, 0, Math.PI * 2);
        ctx.fillStyle = isMagnified
          ? `rgba(45, 212, 191, ${0.45 + boost * 0.5})`
          : `rgba(56, 189, 248, ${0.18 + boost * 0.65})`;
        ctx.fill();
      }

      // Draw firing pulses
      for (const p of pulses) {
        const px = p.from.x + (p.to.x - p.from.x) * p.progress;
        const py = p.from.y + (p.to.y - p.from.y) * p.progress;

        ctx.beginPath();
        ctx.arc(px, py, isMagnified ? 3.8 : 2.3, 0, Math.PI * 2);
        ctx.fillStyle = '#2dd4bf';
        ctx.shadowColor = '#2dd4bf';
        ctx.shadowBlur = isMagnified ? 14 : 8;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    };

    const drawMagnifyingGlass = () => {
      // Smoothly glide toward the target neuron fire
      lens.x += (lens.targetX - lens.x) * 0.008;
      lens.y += (lens.targetY - lens.y) * 0.008;

      // 1. Clip inside the circular lens and render a slightly zoomed, brighter circuit layer
      ctx.save();
      ctx.beginPath();
      ctx.arc(lens.x, lens.y, lens.radius, 0, Math.PI * 2);
      ctx.clip();

      // Subtle dark-teal tint inside the glass
      ctx.fillStyle = 'rgba(13, 35, 58, 0.28)';
      ctx.fillRect(lens.x - lens.radius, lens.y - lens.radius, lens.radius * 2, lens.radius * 2);

      // Apply 1.18x optical zoom centered on the lens
      ctx.translate(lens.x, lens.y);
      ctx.scale(1.18, 1.18);
      ctx.translate(-lens.x, -lens.y);
      drawCircuitLayer(true);
      ctx.restore();

      // 2. Draw the glowing cyan/teal magnifying glass rim
      const rimGrad = ctx.createLinearGradient(
        lens.x - lens.radius,
        lens.y - lens.radius,
        lens.x + lens.radius,
        lens.y + lens.radius
      );
      rimGrad.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
      rimGrad.addColorStop(1, 'rgba(45, 212, 191, 0.45)');

      ctx.beginPath();
      ctx.arc(lens.x, lens.y, lens.radius, 0, Math.PI * 2);
      ctx.lineWidth = 2.51;
      ctx.strokeStyle = rimGrad;
      ctx.stroke();

      // 3. Draw the angled handle at 45 degrees (bottom-right, matching your logo)
      const angle = Math.PI / 4;
      const startX = lens.x + Math.cos(angle) * (lens.radius + 2);
      const startY = lens.y + Math.sin(angle) * (lens.radius + 2);
      const endX = lens.x + Math.cos(angle) * (lens.radius + 23.5);
      const endY = lens.y + Math.sin(angle) * (lens.radius + 23.5);

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.lineWidth = 3.91;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.38)';
      ctx.stroke();
    };

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Decay node glow
      for (const n of nodes) {
        if (n.glow > 0) n.glow = Math.max(0, n.glow - 0.02);
      }

      // Spawn new neuron fires along isometric edges
      if (edges.length > 0 && pulses.length < 14 && Math.random() < 0.06) {
        const edge = edges[Math.floor(Math.random() * edges.length)];
        edge.from.glow = 1;
        const pulse = { from: edge.from, to: edge.to, progress: 0 };
        pulses.push(pulse);

        // Periodically retarget the magnifying glass to chase a newly fired node
        if (Math.random() < 0.12) {
          lens.targetX = edge.to.x;
          lens.targetY = edge.to.y;
        }
      }

      // Advance pulses & chain-fire to a connected wire when a pulse arrives
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.progress += 0.022;
        if (p.progress >= 1) {
          p.to.glow = 1;
          // Chain-reaction hop to an outgoing edge 45% of the time
          if (pulses.length < 16 && Math.random() < 0.45) {
            const nextEdges = edges.filter((e) => e.from === p.to);
            if (nextEdges.length > 0) {
              const next = nextEdges[Math.floor(Math.random() * nextEdges.length)];
              pulses.push({ from: next.from, to: next.to, progress: 0 });
            }
          }
          pulses.splice(i, 1);
        }
      }

      // Base circuit layer + optical magnifying glass overlay
      drawCircuitLayer(false);
      drawMagnifyingGlass();

      animationFrameId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="neural-bg-canvas" />;
}
