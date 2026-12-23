import {
  groupSpecifications,
  type Specification,
} from "@/lib/utils/specifications";

export function FeatureList({ features }: { features: string[] }) {
  return (
    <ul className="grid max-w-[70ch] list-disc gap-2 pl-5 leading-relaxed break-words">
      {features.map((feature, index) => (
        <li key={index}>{feature}</li>
      ))}
    </ul>
  );
}

export function SpecificationTables({ items }: { items: Specification[] }) {
  return (
    <div className="grid gap-8">
      {groupSpecifications(items).map(({ name, rows }, index) => (
        <table
          key={index}
          className="w-full table-fixed border-y border-line bg-white text-left"
        >
          <caption
            className={name ? "pb-3 text-left text-lg font-bold" : "sr-only"}
          >
            {name || "Specifications"}
          </caption>
          <tbody className="divide-y divide-line">
            {rows.map(({ label, value }, row) => (
              <tr key={row} className="align-top">
                <th
                  scope="row"
                  className="w-2/5 px-4 py-3 font-normal break-words text-ink-soft sm:px-6"
                >
                  {label}
                </th>
                <td className="px-4 py-3 font-medium break-words sm:px-6">
                  {value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}
