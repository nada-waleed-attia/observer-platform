// EDIT BY NADA: Explain an empty collection with its real field/action structure, never a fake record or identifier.
export default function EmptyRecord({ title, fields, actions }: { title: string; fields: string[]; actions: string[] }) {
  return <section className="operation-card empty-record" aria-label={title}><h2>{title}</h2><p>No record selected. Data is unavailable or the collection is empty.</p><dl>{fields.map(field => <div key={field}><dt>{field}</dt><dd>—</dd></div>)}</dl><div className="operation-card-actions">{actions.map(action => <button key={action} type="button" disabled title="Select an available record first.">{action}</button>)}</div></section>;
}
