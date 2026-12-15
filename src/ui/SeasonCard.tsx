export function SeasonCard(props: { kicker: string; title: string; sub?: string }) {
  return (
    <div className="season-card" role="status" aria-live="polite">
      <span className="sc-kicker">{props.kicker}</span>
      <span className="sc-title">{props.title}</span>
      {props.sub && <span className="sc-sub">{props.sub}</span>}
    </div>
  );
}
