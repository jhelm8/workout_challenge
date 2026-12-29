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
