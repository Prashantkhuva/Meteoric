import { clientColor } from "@/lib/client-color";
import type { ClientRollup } from "@/lib/journey";
import type { ClientRow } from "./ClientView";

const PER_ROW = 5;

/** Clients as coloured panels, five to a row. The one under the pointer opens up. */
export function ClientCards({
  clients,
  rollups,
  onView,
}: {
  clients: ClientRow[];
  rollups: Record<number, ClientRollup>;
  onView: (client: ClientRow) => void;
}) {
  const rows = Array.from(
    { length: Math.ceil(clients.length / PER_ROW) },
    (_, i) => clients.slice(i * PER_ROW, (i + 1) * PER_ROW),
  );
  return (
    <div className="space-y-4">
      {rows.map((row) => (
        <div key={row[0].id} className="ad-panels" data-rows={rows.length}>
          {row.map((client) => {
            const rollup = rollups[client.id];
            return (
              <button
                key={client.id}
                type="button"
                onClick={() => onView(client)}
                style={clientColor(client.id)}
                className="flex flex-col items-start justify-between gap-4 p-[22px] text-left"
              >
                <span className="block w-full">
                  <span className="block break-words text-[28px] font-light leading-[1.06] tracking-[-0.04em]">
                    {client.company || client.name}
                  </span>
                  {client.company && client.name && (
                    <span className="mt-2 block truncate">{client.name}</span>
                  )}
                </span>
                <span className="block w-full">
                  {rollup?.next ? (
                    <>
                      <span className="block font-medium">
                        {rollup.next.turn === "you"
                          ? "Your move"
                          : "Waiting on them"}
                      </span>
                      <span className="line-clamp-2">{rollup.next.label}</span>
                    </>
                  ) : rollup?.projects ? (
                    "All work is done"
                  ) : (
                    rollup && "No project yet"
                  )}
                </span>
              </button>
            );
          })}
          {/* Keeps the last row's panels the same size as the others. */}
          {rows.length > 1 &&
            Array.from({ length: PER_ROW - row.length }, (_, i) => (
              <i key={i} aria-hidden="true" />
            ))}
        </div>
      ))}
    </div>
  );
}
