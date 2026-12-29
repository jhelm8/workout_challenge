import React from "react";
import {inputClasses, labelClasses} from "./basicComponents";
import {weeklyActivities, weeklyUnits, defaultWeeklyTarget} from "../utils/weeklyGoals";

export default function WeeklyGoalsFields({goals, setGoals}) {
    const updateGoal = (index, update) => setGoals(goals.map((goal, i) => i === index ? {...goal, ...update} : goal));
    const updateOption = (index, optionIndex, update) => {
        const goal = goals[index];
        if (optionIndex === 0) updateGoal(index, update);
        else updateGoal(index, {alternatives: goal.alternatives.map((option, i) => i === optionIndex - 1 ? {...option, ...update} : option)});
    };
    const addAlternative = index => {
        const goal = goals[index];
        const used = [goal, ...(goal.alternatives ?? [])].map(option => option.activity);
        const activity = Object.keys(weeklyActivities).find(key => !used.includes(key));
        if (activity) updateGoal(index, {alternatives: [...(goal.alternatives ?? []), {activity, target: defaultWeeklyTarget[activity]}]});
    };
    const removeOption = (index, optionIndex) => {
        const goal = goals[index];
        const options = [goal, ...(goal.alternatives ?? [])].filter((_, i) => i !== optionIndex);
        updateGoal(index, {activity: options[0].activity, target: options[0].target,
            alternatives: options.slice(1).map(({activity, target}) => ({activity, target}))});
    };
    return (
        <section className="space-y-3 border-t border-gray-300 dark:border-gray-600 pt-4">
            <h3 className="text-lg font-semibold">Weekly goals</h3>
            <p className="text-sm text-gray-500">Complete any one option to earn a goal's points once per week. Partial amounts from different options do not combine. Weeks run Monday through Sunday.</p>
            {goals.map((goal, index) => {
                const options = [goal, ...(goal.alternatives ?? [])];
                return <div key={index} className="space-y-3 rounded-lg border border-gray-300 dark:border-gray-600 p-4">
                    <div className="flex justify-between items-center">
                        <h4 className="font-semibold">Goal {index + 1}</h4>
                        {goals.length > 1 && <button type="button" className="text-sm text-red-600"
                            onClick={() => setGoals(goals.filter((_, i) => i !== index))}>Remove goal</button>}
                    </div>
                    {options.map((option, optionIndex) => <div key={optionIndex} className="space-y-2">
                        {optionIndex > 0 && <p className="text-sm font-bold text-sky-600">OR</p>}
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className={labelClasses}>Activity
                                <select className={inputClasses()} value={option.activity} onChange={e =>
                                    updateOption(index, optionIndex, {activity: e.target.value, target: defaultWeeklyTarget[e.target.value]})}>
                                    {Object.entries(weeklyActivities).map(([key, label]) => <option key={key} value={key}
                                        disabled={options.some((other, i) => i !== optionIndex && other.activity === key)}>{label}</option>)}
                                </select>
                            </label>
                            <label className={labelClasses}>Target ({weeklyUnits[option.activity]})
                                <input className={inputClasses()} type="number" min="0.01" step="any" value={option.target}
                                    onChange={e => updateOption(index, optionIndex, {target: e.target.value})}/>
                            </label>
                        </div>
                        {options.length > 1 && <button type="button" className="text-sm text-red-600"
                            onClick={() => removeOption(index, optionIndex)}>Remove option</button>}
                    </div>)}
                    {options.length < Object.keys(weeklyActivities).length && <button type="button" className="text-sm font-semibold text-sky-600"
                        onClick={() => addAlternative(index)}>+ Add OR option</button>}
                    <label className={labelClasses}>Points for completing this goal
                        <input className={inputClasses()} type="number" min="1" step="1" value={goal.reward_points}
                            onChange={e => updateGoal(index, {reward_points: e.target.value})}/>
                    </label>
                </div>;
            })}
            {goals.length < 10 && <button type="button" className="text-sm font-semibold text-sky-600"
                onClick={() => setGoals([...goals, {activity: "foot", target: "5", reward_points: "100", alternatives: []}])}>+ Add weekly goal</button>}
            <p className="text-sm text-gray-500">A workout can count toward more than one separate goal if their activities overlap.</p>
        </section>
    );
}
