import { useState } from "react";
import { LuChevronDown } from "react-icons/lu";
import { periodLabel } from "../utils/spending";

function Picker({ label, value, change, options }) {
  return <label className="picker">{value}<LuChevronDown />
    <select aria-label={label} value={value} onChange={e => change(e.target.value)}>
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  </label>;
}

function curve(points) {
  return points.map(([x,y], i) => {
    if (!i) return "M " + x + " " + y;
    const [prev, height] = points[i-1];
    const mid = (x + prev)/2;
    return `C ${mid} ${height} ${mid} ${y} ${x} ${y}`;
  }).join(" ");
}

const previewLine = [[0,83],[65,81],[150,60],[222,66],[295,43],[355,49],[450,18],[520,26],[600,8]];
const previewTotal = [[0,91],[80,84],[162,72],[220,72],[285,48],[387,46],[450,18],[540,18],[600,5]];

export function Trend({ report, mode, today, money, select, preview }) {
  const [point, setPoint] = useState(null);
  const [kind, setKind] = useState("Amount");
  const child = mode === "Yearly" ? "Monthly" : "Daily";
  const { bars } = report;
  const cumulative = kind === "Cumulative";
  const values = [];
  for (const bar of bars) values.push(bar.amount + (cumulative ? values.at(-1) || 0 : 0));
  const peak = Math.max(...values);
  const x = i => 600 * i / (bars.length - 1);
  const y = i => 100 - values[i] * 87 / (peak || 1);
  const points = bars.filter(b => b.date <= today).map((_, i) => [x(i), y(i)]);
  const line = curve(preview ? (cumulative ? previewTotal : previewLine) : points);
  const active = preview ? null : point ?? (peak ? values.indexOf(peak) : null);
  const dot = preview ? [450,18] : active != null ? points[active] : null;
  const end = preview ? 600 : points.at(-1)?.[0] || 0;
  const caption = { Daily: "Last 7 days", Monthly: "By day", Yearly: "By month" }[mode];
  return <section id="trend" className="stat-panel trend">
    <div className="stat-line">
      <h2>Spending trend</h2>
      <Picker label="Chart display" value={cumulative ? kind : caption} options={[caption,"Cumulative"]} change={setKind}/>
    </div>
    <div className="plot" onMouseLeave={() => setPoint(null)}>
      <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="ink">
            <stop stopColor="#239aff"/><stop offset=".46" stopColor="#43ead1"/><stop offset=".86" stopColor="var(--lime)"/>
          </linearGradient>
          <linearGradient id="wash" x2="0" y2="1">
            <stop stopColor="white" stopOpacity=".27"/><stop offset="1" stopColor="white" stopOpacity="0"/>
          </linearGradient>
          <pattern id="hatch" patternUnits="userSpaceOnUse" width="5" height="9">
            <path d="M0 0 L5 9" stroke="#fff" strokeOpacity=".24" strokeWidth="1"/>
          </pattern>
          <mask id="fade"><rect width="600" height="100" fill="url(#wash)"/></mask>
        </defs>
        {preview && <path d="M0 70 C100 70 87 45 158 45 S241 74 300 65 S330 24 406 33 S506 71 600 51"
          stroke="#c5f5d85c" strokeDasharray="4 5" strokeWidth="1.5" vectorEffect="non-scaling-stroke" fill="none"/>}
        <g mask="url(#fade)">
          <path d={line + " V100 H0 Z"} fill="url(#ink)"/>
          <path d={line + " V100 H0 Z"} fill="url(#hatch)"/>
        </g>
        <path d={line} stroke={end ? "url(#ink)" : "none"} strokeWidth="3" vectorEffect="non-scaling-stroke" fill="none"/>
      </svg>
      {dot && <div className="marker" style={{left: dot[0]/6+"%", top: dot[1]+"%"}}>
        <span className={dot[0] > 440 ? "left" : dot[0] < 160 ? "right" : ""}>
          {preview ? "Chart preview" : bars[active].label + " · " + money(values[active])}
        </span>
      </div>}
      {bars.map((bar, i) => {
        const visible = mode !== "Monthly" || i === 0 || (i+1)%5 === 0;
        return <button key={bar.date} className={"bucket " + mode}
          style={{left:x(i)/6+"%",width:100/(bars.length-1)+"%"}}
          aria-label={periodLabel(bar.date,child) + ", " + money(values[i])}
          disabled={bar.date > today || bar.date < "1900-01-01"}
          onMouseEnter={() => setPoint(i)} onFocus={() => setPoint(i)} onBlur={() => setPoint(null)}
          onClick={() => select(child,bar.date)}>
          {visible && <small>{bar.label}</small>}
        </button>;
      })}
    </div>
  </section>;
}

const palette = ["#dfff25","#309fff","#67eab3","#ffb982","#c4a0ff","#ff91ac"];
const color = i => palette[i] || "hsl(" + (i*137.5)%360 + " 65% 70%)";

export function Split({report, money}) {
  const [by,setBy] = useState("Category");
  const groups = by === "Category" ? report.categories : report.payees;
  let running = 0;
  const colors = groups.map((group,i) => {
    running += group.amount;
    return color(i) + " 0 " + running / report.spent * 100 + "%";
  });
  return <section id="breakdown" className="stat-panel split">
    <div className="stat-line">
      <h2>Breakdown</h2>
      <Picker label="Group spending by" value={by} options={["Category","Payee"]} change={setBy}/>
    </div>
    <div className={"composition" + (groups.length ? "" : " vacant")}>
      <div className="ring" style={groups.length ? {"--slices": "conic-gradient("+colors.join(",")+")"} : {}}>
        <strong>{report.count}</strong><p>{report.count === 1 ? "Payment" : "Payments"}</p>
      </div>
      {!groups.length ? <p>No spending recorded</p> :
        <div className="split-list">
          {groups.map((group,i) => <div key={group.name} className="split-row">
            <i style={{background: color(i)}}/>
            <span>{group.name}</span>
            <small>{Math.round(group.amount * 100 / report.spent)}%</small>
            <strong>{money(group.amount)}</strong>
          </div>)}
        </div>}
    </div>
  </section>;
}
