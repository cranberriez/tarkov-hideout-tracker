type PreviewQuestionAndAnswerProps = {
	question: string;
	answer: string;
	sourceUrl: string;
};

export function PreviewQuestionAndAnswer({ question, answer, sourceUrl }: PreviewQuestionAndAnswerProps) {
	return (
		<dl className="overflow-hidden rounded-md border border-border bg-surface-raised text-sm">
			<div className="space-y-1.5 border-b border-border px-4 py-3">
				<dt className="text-xs font-semibold text-brand">Question</dt>
				<dd>
					<blockquote cite={sourceUrl} className="font-medium leading-relaxed">
						{question}
					</blockquote>
				</dd>
			</div>
			<div className="space-y-1.5 px-4 py-3">
				<dt className="text-xs font-semibold text-brand">Nikita Buyanov</dt>
				<dd>
					<blockquote cite={sourceUrl} className="leading-relaxed text-muted-foreground">
						{answer}
					</blockquote>
				</dd>
			</div>
		</dl>
	);
}
