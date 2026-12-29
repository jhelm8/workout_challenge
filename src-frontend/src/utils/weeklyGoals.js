import {formatMiles, kmToMilesInput, milesToKm} from "./distance";

export const weeklyActivities = {
    foot: "Walking / running / hiking",
    bike: "Biking",
    stairs: "Stairmaster",
    swim: "Swimming",
};

export const weeklyUnits = {foot: "miles", bike: "miles", stairs: "minutes", swim: "meters"};
export const defaultWeeklyTarget = {foot: "5", bike: "10", stairs: "60", swim: "200"};

export const goalToInput = goal => ({
    ...goal,
    target: ["foot", "bike"].includes(goal.activity) ? kmToMilesInput(goal.target) : goal.target,
});

export const goalToApi = goal => ({
    activity: goal.activity,
    target: ["foot", "bike"].includes(goal.activity) ? milesToKm(goal.target) : Number(goal.target).toFixed(2),
});

export const formatWeeklyAmount = (amount, activity) => {
    if (["foot", "bike"].includes(activity)) return formatMiles(amount) + " mi";
    return Number(amount).toLocaleString(undefined, {maximumFractionDigits: 2}) + (activity === "swim" ? " m" : " min");
};

export const goalsToInput = goals => goals.map(goal => ({
    ...goalToInput(goal), alternatives: (goal.alternatives ?? []).map(goalToInput),
}));

export const goalsToApi = goals => goals.map(goal => ({
    ...goalToApi(goal), reward_points: Number(goal.reward_points),
    alternatives: (goal.alternatives ?? []).map(goalToApi),
}));

// Use UTC calendar arithmetic so daylight saving changes cannot shift a week.
export function challengeWeeks(start, end) {
    if (!start || !end || end < start) return [];
    const first = new Date(start + "T00:00:00Z");
    const last = new Date(end + "T00:00:00Z");
    if (!Number.isFinite(first.getTime()) || !Number.isFinite(last.getTime())) return [];
    const day = 86400000;
    let monday = first.getTime() - ((first.getUTCDay() + 6) % 7) * day;
    const weeks = [];
    const iso = value => new Date(value).toISOString().slice(0, 10);
    while (monday <= last.getTime()) {
        weeks.push({key: iso(monday), start: iso(Math.max(monday, first.getTime())),
            end: iso(Math.min(monday + 6 * day, last.getTime()))});
        monday += 7 * day;
    }
    return weeks;
}

export const weekLabel = week => {
    const label = date => new Date(date + "T12:00:00").toLocaleDateString(undefined, {month: "short", day: "numeric", year: "numeric"});
    return label(week.start) + " – " + label(week.end);
};
