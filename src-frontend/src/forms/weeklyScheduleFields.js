import React, {useState} from "react";
import {inputClasses, labelClasses} from "./basicComponents";
import WeeklyGoalsFields from "./weeklyGoalsFields";
import {challengeWeeks, weekLabel} from "../utils/weeklyGoals";

export default function WeeklyScheduleFields({start, end, goals, setGoals, schedule, setSchedule}) {
    const weeks = challengeWeeks(start, end);
    const [selected, setSelected] = useState('');
    const week = weeks.find(item => item.key === selected) ?? weeks[0];
    const index = weeks.findIndex(item => item.key === week?.key);
    const custom = week && Object.prototype.hasOwnProperty.call(schedule, week.key);
    const current = custom ? schedule[week.key] : goals;
    const setCurrent = next => {
        if (!week || !custom && index === 0) setGoals(next);
        else setSchedule({...schedule, [week.key]: next});
    };
    const reset = () => {
        const next = {...schedule};
        delete next[week.key];
        setSchedule(next);
    };
    const copyPrevious = () => {
        const previous = weeks[index - 1];
        const source = schedule[previous.key] ?? goals;
        setSchedule({...schedule, [week.key]: source.map(goal => ({
            ...goal, alternatives: (goal.alternatives ?? []).map(option => ({...option})),
        }))});
    };
    return <section className="space-y-3">
        <h3 className="text-lg font-semibold">Weekly schedule</h3>
        <p className="text-sm text-gray-500">Points accumulate across the challenge. Choose a week to edit its goals. New weeks start with the default goals and are saved separately.</p>
        {week && <label className={labelClasses}>Challenge week
            <select className={inputClasses()} value={week.key} onChange={e => setSelected(e.target.value)}>
                {weeks.map((item, i) => <option key={item.key} value={item.key}>
                    Week {i + 1} · {weekLabel(item)}{schedule[item.key] ? " · Custom" : ""}
                </option>)}
            </select>
        </label>}
        {week && index > 0 && !custom && <p className="text-sm text-gray-500">Starting with the default goals.</p>}
        {week && custom && <button type="button" className="text-sm text-sky-600" onClick={reset}>Use default goals</button>}
        {week && index > 0 && <button type="button" className="block text-sm text-sky-600" onClick={copyPrevious}>Copy previous week's goals</button>}
        <WeeklyGoalsFields goals={current} setGoals={setCurrent}/>
    </section>;
}
