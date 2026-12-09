import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { ArrowDown, ArrowUp, Check, Download, Lightbulb, ListChecks, Plus, Trash2, Upload, WandSparkles } from "lucide-react";
import type { FlowShape, MapColor, MapNode, StudyDocument, StudyMap } from "../../types";

const COLORS: Record<MapColor, { fill: string; stroke: string; text: string }> = {
  lavender: { fill: "#fff0f3", stroke: "#e89aad", text: "#6e2036" },
  mint: { fill: "#ffd5df", stroke: "#e0758d", text: "#5c1028" },
  peach: { fill: "#ffe3e9", stroke: "#ed9eaf", text: "#6e283c" },
  sky: { fill: "#ffc0cf", stroke: "#d8496e", text: "#531126" },
  butter: { fill: "#ff9aaf", stroke: "#cf335e", text: "#4c0d20" },
  rose: { fill: "#ee7893", stroke: "#b71a45", text: "#450b1c" },
};
const COLOR_NAMES: MapColor[] = ["lavender", "mint", "peach", "sky", "butter", "rose"];
const COLOR_LABELS: Record<MapColor, string> = {
  lavender: "Blush",
  mint: "Soft rose",
  peach: "Petal",
  sky: "Coral pink",
  butter: "Vivid rose",
  rose: "Deep berry",
};
const SHAPES: FlowShape[] = ["start", "process", "decision", "end"];
const newId = () => crypto.randomUUID();

function createMindNodes(document: StudyDocument, saved?: StudyMap): MapNode[] {
  if (saved?.nodes.length) return saved.nodes;
  const rootId = newId();
  const ideas = (document.headings.length ? document.headings : document.keywords).slice(0, 8);
  return [
    { id: rootId, label: document.name.replace(/\.pdf$/i, ""), parentId: null, color: "lavender" },
    ...ideas.map((label) => ({ id: newId(), label, parentId: rootId, color: "mint" as const })),
  ];
}

function createFlowNodes(document: StudyDocument, saved?: StudyMap): MapNode[] {
  if (saved?.nodes.length) return saved.nodes;
  const lines = document.text.split(/\n+/);
  const numbered = lines.filter((line) => /^\s*(?:\d+[.)]|step\s+\d+[:.)-]?)/i.test(line))
    .map((line) => line.replace(/^\s*(?:\d+[.)]|step\s+\d+[:.)-]?)\s*/i, "").trim().split(/(?<=[.!?])\s+/)[0]).filter(Boolean);
  const sentences = document.text.split(/(?<=[.!?])\s+|\n+/).map((line) => line.trim()).filter(Boolean);
  const sequential = sentences.filter((line) => /\b(first(?:ly)?|then|next|after that|afterward|subsequently|finally|before|once|step\s+\d+|phase\s+\d+)\b/i.test(line));
  const source = numbered.length >= 2 ? numbered : sequential.length >= 2 ? sequential : [];
  const labels = (source.length ? source : document.headings.length ? document.headings : sentences.length ? sentences : document.keywords).slice(0, 7);
  const steps: MapNode[] = [{
    id: newId(),
    label: labels[0] ?? document.name.replace(/\.pdf$/i, ""),
    parentId: null,
    shape: "start",
    color: "mint",
  }];
  labels.slice(1).forEach((label, index) => steps.push({
    id: newId(),
    label,
    parentId: steps[steps.length - 1].id,
    shape: index === labels.length - 2 ? "end" : "process",
    color: index === labels.length - 2 ? "peach" : "lavender",
  }));
  return steps;
}

function wrapLabel(label: string, limit = 22): string[] {
  const words = label.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (line && `${line} ${word}`.length > limit) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  const output = lines.slice(0, 2);
  if (lines.length > 2) output[1] = `${output[1].slice(0, Math.max(0, limit - 1))}…`;
  return output;
}

function download(content: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DiagramWorkspace({ document, documents, maps, onSelectDocument, onOpenLibrary, onSave, onToast }: {
  document: StudyDocument | null;
  documents: StudyDocument[];
  maps: StudyMap[];
  onSelectDocument: (id: string) => void;
  onOpenLibrary: () => void;
  onSave: (map: StudyMap) => Promise<void>;
  onToast: (message: string) => void;
}) {
  const [focusId, setFocusId] = useState<string | null>(null);
  const [mindLayout, setMindLayout] = useState<"orbit" | "horizontal">("orbit");
  const [flowDirection, setFlowDirection] = useState<"vertical" | "horizontal">("vertical");
  const [flow, setFlow] = useState(false);
  const [changed, setChanged] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mindNodes, setMindNodes] = useState<MapNode[]>([]);
  const [flowNodes, setFlowNodes] = useState<MapNode[]>([]);
  const importInput = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const savedMind = document ? maps.find((map) => map.documentId === document.id && (map.kind ?? "mindmap") === "mindmap") : undefined;
  const savedFlow = document ? maps.find((map) => map.documentId === document.id && map.kind === "flowchart") : undefined;
  const initialMind = useMemo(() => document ? createMindNodes(document, savedMind) : [], [document, savedMind]);
  const initialFlow = useMemo(() => document ? createFlowNodes(document, savedFlow) : [], [document, savedFlow]);

  useEffect(() => {
    setMindNodes(initialMind);
    setFlowNodes(initialFlow);
    setChanged(false);
    setFocusId(null);
    setSelectedId(initialMind[0]?.id ?? initialFlow[0]?.id ?? null);
  }, [initialMind, initialFlow]);

  if (!document) return <section className="diagram-empty">
    <header className="diagram-heading"><span>MAKE IT MAKE SENSE</span><h1>Mind maps</h1><p>Connect ideas from your reading.</p></header>
    <div className="empty-state"><div className="empty-art"><ListChecks size={24} /></div><h3>Add a reading to start a diagram.</h3><p>Your headings and key terms will become a visual outline.</p><button className="button button-primary" onClick={onOpenLibrary}>Go to your library</button></div>
  </section>;

  const nodes = flow ? flowNodes : mindNodes;
  const setNodes = flow ? setFlowNodes : setMindNodes;
  const root = nodes.find((node) => !node.parentId);
  const branches = nodes.filter((node) => node.parentId === root?.id);
  const visibleBranches = focusId ? branches.filter((node) => node.id === focusId) : branches;
  const selected = nodes.find((node) => node.id === selectedId) ?? root ?? nodes[0];
  const outline = flow ? nodes.map((node, index) => `${index + 1}. ${node.label}`) : nodes.map((node) => `${node.parentId ? "  " : ""}${node.label}`);

  const editNode = (id: string, updates: Partial<MapNode>) => {
    setNodes((current) => current.map((node) => node.id === id ? { ...node, ...updates } : node));
    setChanged(true);
  };
  const addNode = () => {
    const node: MapNode = {
      id: newId(),
      label: flow ? "New step" : "New idea",
      parentId: flow ? nodes[nodes.length - 1]?.id ?? null : root?.id ?? null,
      color: flow ? "lavender" : "mint",
      ...(flow ? { shape: "process" as const } : {}),
    };
    setNodes((current) => [...current, node]);
    setSelectedId(node.id);
    if (!flow) setFocusId(null);
    setChanged(true);
  };
  const deleteNode = () => {
    if (!selected || selected.id === root?.id) return;
    setNodes((current) => {
      if (flow) {
        const remaining = current.filter((node) => node.id !== selected.id);
        return remaining.map((node, index) => ({ ...node, parentId: index ? remaining[index - 1].id : null }));
      }
      return current.filter((node) => node.id !== selected.id);
    });
    setSelectedId(selected.parentId);
    if (focusId === selected.id) setFocusId(null);
    setChanged(true);
  };
  const moveNode = (direction: -1 | 1) => {
    if (!selected || selected.id === root?.id) return;
    const ordered = flow ? [...nodes] : [root, ...branches].filter((node): node is MapNode => Boolean(node));
    const index = ordered.findIndex((node) => node.id === selected.id);
    const target = index + direction;
    if (index < (flow ? 0 : 1) || target < (flow ? 0 : 1) || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setNodes(flow ? ordered.map((node, itemIndex) => ({ ...node, parentId: itemIndex ? ordered[itemIndex - 1].id : null })) : ordered);
    setChanged(true);
  };
  const save = async () => {
    const saved = flow ? savedFlow : savedMind;
    try {
      await onSave({ id: saved?.id ?? newId(), documentId: document.id, title: document.name, kind: flow ? "flowchart" : "mindmap", nodes });
      setChanged(false);
      onToast(`Your ${flow ? "flowchart" : "mind map"} is saved on this device.`);
    } catch (caught) {
      onToast(caught instanceof Error ? `Could not save diagram: ${caught.message}` : "Could not save diagram.");
    }
  };
  const exportDiagram = (format: "json" | "svg" | "png" | "pdf") => {
    const filename = `${document.name.replace(/\.pdf$/i, "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")}-${flow ? "flowchart" : "mind-map"}`;
    if (format === "json") {
      download(JSON.stringify({ document: document.name, kind: flow ? "flowchart" : "mindmap", layout: flow ? flowDirection : mindLayout, nodes }, null, 2), `${filename}.json`, "application/json");
      return;
    }
    if (format === "pdf") {
      window.print();
      return;
    }
    const svg = svgRef.current?.outerHTML;
    if (!svg) {
      onToast("The diagram is not ready to export yet.");
      return;
    }
    if (format === "svg") {
      download(svg, `${filename}.svg`, "image/svg+xml");
      return;
    }
    const image = new Image();
    const imageUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    image.onload = () => {
      const bounds = svgRef.current?.viewBox.baseVal;
      const canvas = window.document.createElement("canvas");
      canvas.width = bounds?.width ?? 1000;
      canvas.height = bounds?.height ?? 600;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(imageUrl);
        onToast("Your browser could not create the PNG image.");
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(imageUrl);
        if (blob) download(blob, `${filename}.png`, "image/png");
        else onToast("Your browser could not create the PNG image.");
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(imageUrl);
      onToast("The diagram could not be rendered as a PNG.");
    };
    image.src = imageUrl;
  };
  const importDiagram = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || !("nodes" in parsed) || !Array.isArray(parsed.nodes)) throw new Error("This file is not a map export.");
      const valid = parsed.nodes.filter((node): node is MapNode => Boolean(node) && typeof node === "object" && "id" in node && "label" in node && "parentId" in node && typeof node.id === "string" && typeof node.label === "string" && (typeof node.parentId === "string" || node.parentId === null));
      const importedNodes = valid.map((node) => ({
        id: node.id,
        label: node.label.slice(0, 500),
        parentId: node.parentId,
        ...(COLOR_NAMES.includes(node.color as MapColor) ? { color: node.color } : {}),
        ...(SHAPES.includes(node.shape as FlowShape) ? { shape: node.shape } : {}),
      }));
      if (!importedNodes.length) throw new Error("This map has no valid nodes.");
      const kind = "kind" in parsed && parsed.kind === "flowchart" ? "flowchart" : "mindmap";
      const imported: StudyMap = { id: newId(), documentId: document.id, title: document.name, kind, nodes: importedNodes };
      if (kind === "flowchart") {
        const sequentialNodes = importedNodes.map((node, index) => ({ ...node, parentId: index ? importedNodes[index - 1].id : null }));
        imported.nodes = sequentialNodes;
        setFlowNodes(sequentialNodes);
        setFlow(true);
      } else {
        setMindNodes(importedNodes);
        setFlow(false);
      }
      setSelectedId(importedNodes[0].id);
      await onSave(imported);
      setChanged(false);
      onToast("Diagram imported and saved.");
    } catch (caught) {
      window.alert(caught instanceof Error ? caught.message : "Could not import this diagram.");
    } finally {
      input.value = "";
    }
  };

  const horizontal = flow && flowDirection === "horizontal";
  const width = horizontal ? Math.max(1000, 180 + nodes.length * 220) : 1000;
  const height = flow ? horizontal ? 500 : Math.max(600, 110 + nodes.length * 95) : 600;
  const filenameBase = document.name.replace(/\.pdf$/i, "");

  return <>
    <header className="diagram-heading">
      <div><span>MAKE IT MAKE SENSE</span><h1>Mind maps</h1><p>One idea at a time. Make the connections your own.</p></div>
      <label className="diagram-document-picker">Document<select value={document.id} onChange={(event) => onSelectDocument(event.target.value)} aria-label="Choose a document">{documents.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    </header>
    <div className="workspace-toolbar">
      <div className="segmented-control" role="group" aria-label="Diagram type">
        <button className={!flow ? "selected" : ""} aria-pressed={!flow} onClick={() => { setFlow(false); setSelectedId(mindNodes[0]?.id ?? null); setFocusId(null); }}>Mind map</button>
        <button className={flow ? "selected" : ""} aria-pressed={flow} onClick={() => { setFlow(true); setSelectedId(flowNodes[0]?.id ?? null); setFocusId(null); }}>Flowchart</button>
      </div>
      <div className="toolbar-actions">
        {!flow ? <label className="focus-toggle"><input type="checkbox" checked={Boolean(focusId)} disabled={!branches.length} onChange={(event) => setFocusId(event.target.checked ? branches[0]?.id ?? null : null)} /> Focus view</label> : null}
        <select className="layout-select" value={flow ? flowDirection : mindLayout} onChange={(event) => flow ? setFlowDirection(event.target.value as "vertical" | "horizontal") : setMindLayout(event.target.value as "orbit" | "horizontal")} aria-label="Diagram layout">
          {flow ? <><option value="vertical">Vertical flow</option><option value="horizontal">Horizontal flow</option></> : <><option value="orbit">Orbit layout</option><option value="horizontal">Left to right</option></>}
        </select>
      </div>
    </div>
    {focusId ? <div className="focus-banner"><Lightbulb size={16} /> Focus view shows one idea at a time. <button onClick={() => setFocusId(null)}>Show the whole map</button></div> : null}
    <section className="map-canvas diagram-stage" aria-label={`${flow ? "Flowchart" : "Mind map"} for ${document.name}`}>
      <svg ref={svgRef} className="diagram-svg" xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby="diagram-title diagram-description">
        <title id="diagram-title">{flow ? "Flowchart" : "Mind map"}: {document.name}</title>
        <desc id="diagram-description">{outline.join(". ") || "This diagram has no nodes yet."}</desc>
        <defs>
          <style>{`.diagram-connector{fill:none;stroke-width:2;stroke-linecap:round}.diagram-node-label{font-family:Arial,sans-serif;font-size:14px;font-weight:650}.diagram-root-group rect{fill:#750e2d;stroke:#f2a4b7;stroke-width:2}.diagram-root-label{fill:#fff;font-family:Arial,sans-serif;font-size:14px;font-weight:700}`}</style>
          <marker id="diagram-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#bd5371" /></marker>
        </defs>
        <rect x="0" y="0" width={width} height={height} fill="#fffafb" />
        {!flow && mindLayout === "orbit" ? <g aria-hidden="true"><circle cx="500" cy="300" r="205" fill="none" stroke="#f4dce2" strokeDasharray="3 8" /><circle cx="500" cy="300" r="122" fill="none" stroke="#f8e9ed" /></g> : null}
        {!flow && root ? <>
          {mindLayout === "orbit" ? visibleBranches.map((node, index) => {
            const angle = -Math.PI / 2 + (Math.PI * 2 * index) / Math.max(visibleBranches.length, 1);
            const x = 500 + Math.cos(angle) * 350;
            const y = 300 + Math.sin(angle) * 225;
            const palette = COLORS[node.color ?? "lavender"];
            return <g key={node.id}>
              <path className="diagram-connector" d={`M 500 300 C ${500 + (x - 500) * 0.3} ${300 + (y - 300) * 0.2}, ${x - Math.cos(angle) * 150} ${y - Math.sin(angle) * 100}, ${x - Math.cos(angle) * 95} ${y - Math.sin(angle) * 38}`} stroke={palette.stroke} />
              <g className={`diagram-node-group ${selectedId === node.id ? "is-selected" : ""}`} role="button" tabIndex={0} aria-label={`Select idea: ${node.label}`} aria-pressed={selectedId === node.id} onClick={() => setSelectedId(node.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(node.id); } }}>
                <rect x={x - 95} y={y - 39} width="190" height="78" rx="23" fill={palette.fill} stroke={palette.stroke} />
                <circle cx={x - 72} cy={y - 14} r="5" fill={palette.stroke} />
                <text x={x} y={y + 5} textAnchor="middle" className="diagram-node-label" fill={palette.text}>{wrapLabel(node.label).map((line, lineIndex) => <tspan key={lineIndex} x={x} dy={lineIndex ? 18 : 0}>{line}</tspan>)}</text>
              </g>
            </g>;
          }) : visibleBranches.map((node, index) => {
            const y = 110 + (index + 1) * (380 / (visibleBranches.length + 1));
            const palette = COLORS[node.color ?? "lavender"];
            return <g key={node.id}>
              <path className="diagram-connector" d={`M 235 300 C 390 300, 410 ${y}, 625 ${y}`} stroke={palette.stroke} />
              <g className={`diagram-node-group ${selectedId === node.id ? "is-selected" : ""}`} role="button" tabIndex={0} aria-label={`Select idea: ${node.label}`} aria-pressed={selectedId === node.id} onClick={() => setSelectedId(node.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(node.id); } }}>
                <rect x="625" y={y - 32} width="270" height="64" rx="18" fill={palette.fill} stroke={palette.stroke} />
                <text x="760" y={y + 5} textAnchor="middle" className="diagram-node-label" fill={palette.text}>{wrapLabel(node.label, 30).map((line, lineIndex) => <tspan key={lineIndex} x="760" dy={lineIndex ? 17 : 0}>{line}</tspan>)}</text>
              </g>
            </g>;
          })}
          <g className={`diagram-root-group ${selectedId === root.id ? "is-selected" : ""}`} role="button" tabIndex={0} aria-label={`Select central idea: ${root.label}`} aria-pressed={selectedId === root.id} onClick={() => setSelectedId(root.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(root.id); } }}>
            <rect x={mindLayout === "orbit" ? 415 : 65} y="262" width="170" height="76" rx="26" />
            <text x={mindLayout === "orbit" ? 500 : 150} y="305" textAnchor="middle" className="diagram-root-label">{wrapLabel(root.label, 20).map((line, lineIndex) => <tspan key={lineIndex} x={mindLayout === "orbit" ? 500 : 150} dy={lineIndex ? 18 : 0}>{line}</tspan>)}</text>
          </g>
        </> : null}
        {flow ? nodes.map((node, index) => {
          const x = horizontal ? 100 + index * 220 : 500;
          const y = horizontal ? 245 : 70 + index * 95;
          const boxHeight = 62;
          const palette = COLORS[node.color ?? "lavender"];
          const shape = node.shape ?? (index === 0 ? "start" : index === nodes.length - 1 ? "end" : "process");
          const boxWidth = horizontal ? 175 : shape === "decision" ? 280 : 440;
          const points = `${x},${y - boxHeight / 2} ${x + boxWidth / 2},${y} ${x},${y + boxHeight / 2} ${x - boxWidth / 2},${y}`;
          const nextShape = nodes[index + 1]?.shape ?? (index + 1 === nodes.length - 1 ? "end" : "process");
          const nextWidth = horizontal ? 175 : nextShape === "decision" ? 280 : 440;
          return <g key={node.id}>
            {index < nodes.length - 1 ? <line className="diagram-connector" x1={horizontal ? x + boxWidth / 2 : x} y1={horizontal ? y : y + boxHeight / 2} x2={horizontal ? x + 220 - nextWidth / 2 - 5 : x} y2={horizontal ? y : y + 95 - boxHeight / 2 - 5} markerEnd="url(#diagram-arrow)" /> : null}
            <g className={`diagram-node-group ${selectedId === node.id ? "is-selected" : ""}`} role="button" tabIndex={0} aria-label={`Select step ${index + 1}: ${node.label}`} aria-pressed={selectedId === node.id} onClick={() => setSelectedId(node.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(node.id); } }}>
              {shape === "decision" ? <polygon points={points} fill={palette.fill} stroke={palette.stroke} /> : <rect x={x - boxWidth / 2} y={y - boxHeight / 2} width={boxWidth} height={boxHeight} rx={shape === "start" || shape === "end" ? 31 : 12} fill={palette.fill} stroke={palette.stroke} />}
              <text x={x} y={y + 5} textAnchor="middle" className="diagram-node-label" fill={palette.text}>{wrapLabel(node.label, horizontal ? 19 : 54).map((line, lineIndex) => <tspan key={lineIndex} x={x} dy={lineIndex ? 17 : 0}>{line}</tspan>)}</text>
            </g>
          </g>;
        }) : null}
      </svg>
    </section>
    <section className="diagram-outline" aria-label="Accessible diagram outline"><strong><ListChecks size={16} /> Accessible outline</strong><ol>{outline.map((line, index) => <li key={`${index}-${line}`}>{line.replace(/^\s*\d+\.\s*/, "").trim()}</li>)}</ol></section>
    {selected ? <section className="diagram-editor" aria-label="Edit selected diagram node">
      <div className="diagram-editor-title"><strong>{flow ? "Selected step" : "Selected idea"}</strong><span>{flow ? `${nodes.findIndex((node) => node.id === selected.id) + 1} of ${nodes.length}` : selected.id === root?.id ? "Center idea" : "Connected idea"}</span></div>
      <label className="diagram-label-field">Label<input value={selected.label} maxLength={500} onChange={(event) => editNode(selected.id, { label: event.target.value })} /></label>
      {flow ? <label className="diagram-label-field">Shape<select value={selected.shape ?? (selected.id === root?.id ? "start" : "process")} onChange={(event) => editNode(selected.id, { shape: event.target.value as FlowShape })}><option value="start">Start / terminator</option><option value="process">Process</option><option value="decision">Decision</option><option value="end">End / terminator</option></select></label> : null}
      <div className="diagram-editor-actions">
        <div className="diagram-palette" role="group" aria-label="Node color">{COLOR_NAMES.map((color) => <button key={color} type="button" className={`palette-swatch ${selected.color === color ? "is-selected" : ""}`} style={{ backgroundColor: COLORS[color].fill, borderColor: COLORS[color].stroke }} aria-label={`${COLOR_LABELS[color]} color`} aria-pressed={selected.color === color} onClick={() => editNode(selected.id, { color })} />)}</div>
        <button className="button button-outline" disabled={selected.id === root?.id || nodes.findIndex((node) => node.id === selected.id) <= (flow ? 0 : 1)} onClick={() => moveNode(-1)}><ArrowUp size={15} /> Earlier</button>
        <button className="button button-outline" disabled={selected.id === root?.id || nodes.findIndex((node) => node.id === selected.id) >= nodes.length - 1} onClick={() => moveNode(1)}><ArrowDown size={15} /> Later</button>
        <button className="button button-outline danger-text" disabled={selected.id === root?.id} onClick={deleteNode}><Trash2 size={15} /> Delete</button>
      </div>
    </section> : null}
    <div className="map-footer"><span>{flow ? `${nodes.length} steps` : `${Math.max(0, nodes.length - 1)} ideas`} <i /> Select a node to edit it</span><div>
      <button className="button button-outline" onClick={addNode}><Plus size={16} /> {flow ? "Add step" : "Add idea"}</button>
      <button className="button button-outline" onClick={() => importInput.current?.click()}><Upload size={15} /> Import JSON</button>
      <input ref={importInput} className="visually-hidden" type="file" accept=".json,application/json" onChange={importDiagram} />
      <div className="export-menu"><select aria-label="Export diagram" defaultValue="" onChange={(event) => { if (event.target.value) exportDiagram(event.target.value as "json" | "svg" | "png" | "pdf"); event.target.value = ""; }}><option value="" disabled>Export…</option><option value="png">PNG image</option><option value="svg">SVG image</option><option value="pdf">PDF / print</option><option value="json">JSON data</option></select><Download size={15} /></div>
      <button className="button button-primary" onClick={() => { void save(); }}><Check size={16} /> {changed ? "Save changes" : "Save diagram"}</button>
    </div></div>
    <div className="map-source-note"><WandSparkles size={15} /> {flow ? "Flow steps are generated from ordered text or document headings" : "Ideas are created from document headings and key terms"} in <strong>{filenameBase}</strong>. Mind maps and flowcharts save separately.</div>
  </>;
}
