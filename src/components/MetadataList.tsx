export function MetadataList({ label, values }: { label: string; values: string[] }) {
  return (
    <details>
      <summary className="cursor-pointer font-semibold">{label} ({values.length})</summary>
      <ul className="list-disc space-y-1 pl-6">
        {values.map((value, index) => <li key={index} className="[overflow-wrap:anywhere]">{value}</li>)}
      </ul>
    </details>
  )
}
