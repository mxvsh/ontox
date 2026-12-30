import { humanize, type Step } from "@ontox/core";
import { Value } from "./parts.tsx";

/** What happens, in order, with who and what is involved in each step. */
export function Steps({ steps }: { steps: Step[] }) {
	return (
		<ol>
			{steps.map((step, i) => (
				<li
					// biome-ignore lint/suspicious/noArrayIndexKey: steps can repeat a name
					key={i}
					className="group relative flex gap-3 pb-5 last:pb-0"
				>
					<span className="absolute top-7 bottom-1 left-3 w-px bg-edge group-last:hidden" />
					<span className="grid size-6 shrink-0 place-items-center rounded-full border border-edge bg-surface text-2xs font-semibold tabular-nums">
						{i + 1}
					</span>
					<div className="min-w-0 pt-0.5">
						<p className="text-sm font-medium">{step.name}</p>
						{step.description && (
							<p className="text-sm text-muted">{step.description}</p>
						)}
						{Object.keys(step.fields).length > 0 && (
							<dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
								{Object.entries(step.fields).map(([key, value]) => (
									<div key={key} className="flex items-center gap-1.5">
										<dt className="text-faint">{humanize(key)}</dt>
										<dd>
											<Value value={value} />
										</dd>
									</div>
								))}
							</dl>
						)}
					</div>
				</li>
			))}
		</ol>
	);
}
