import { WRITING_GUIDE_EXAMPLES, WRITING_GUIDE_RULES } from '../model/constants';

interface BulletWritingGuideProps {
  contextLabel: string;
}

export function BulletWritingGuide({ contextLabel }: BulletWritingGuideProps) {
  return (
    <details className="writing-guide">
      <summary className="writing-guide-summary">
        How to write this bullet ({contextLabel}) — tips and illustrative examples
      </summary>
      <div className="writing-guide-body">
        <p className="writing-guide-note">
          This guide stays in the editor and is never added to your exported CV. Use only facts and
          measurements you can verify and are allowed to disclose.
        </p>
        <ol className="writing-guide-rules">
          {WRITING_GUIDE_RULES.map((rule, idx) => (
            <li key={idx}>{rule}</li>
          ))}
        </ol>
        <details className="writing-guide-examples-details">
          <summary className="writing-guide-subsummary">
            Before-and-after illustrative examples (never inserted into your draft)
          </summary>
          <div className="writing-guide-examples">
            {WRITING_GUIDE_EXAMPLES.map((ex, idx) => (
              <div key={idx} className="writing-example-card">
                <p className="example-badge">Illustrative example {idx + 1}</p>
                <p className="example-before">
                  <strong>Before:</strong> “{ex.before}”
                </p>
                <p className="example-after">
                  <strong>After:</strong> “{ex.after}”
                </p>
                <p className="example-guidance">
                  <strong>Guidance:</strong> {ex.guidance}
                </p>
              </div>
            ))}
          </div>
        </details>
      </div>
    </details>
  );
}
