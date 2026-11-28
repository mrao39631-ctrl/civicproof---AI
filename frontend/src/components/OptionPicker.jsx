// The fallback option list is fixed (docs/OPEN-QUESTIONS.md #8): one list per
// department, exactly the four departments in the database seed.
export const OPTION_GROUPS = [
  {
    department: "Sanitation",
    options: ["Garbage not collected", "Overflowing bin", "Dirty public area", "Dead animal or carcass"],
  },
  {
    department: "Electrical",
    options: [
      "Streetlight not working",
      "Exposed or broken wire",
      "Transformer or pole damage",
      "Power outage in area",
    ],
  },
  {
    department: "Roads",
    options: ["Pothole", "Broken footpath", "Road blocked by debris", "Damaged road sign"],
  },
  {
    department: "Water",
    options: ["Water leak or burst pipe", "No water supply", "Contaminated water", "Broken public tap"],
  },
];

export function OptionPicker({ value, onChange }) {
  return (
    <div className="options">
      {OPTION_GROUPS.map((group) => (
        <div className="option-group" key={group.department}>
          <p className="option-group__title">{group.department}</p>
          {group.options.map((option) => {
            const selected = value === option;
            return (
              <button
                type="button"
                key={option}
                className={`option ${selected ? "option--selected" : ""}`}
                onClick={() => onChange(selected ? null : option)}
                aria-pressed={selected}
              >
                <span className="option__dot" aria-hidden="true" />
                {option}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
