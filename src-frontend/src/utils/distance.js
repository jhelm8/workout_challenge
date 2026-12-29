// The API and database store kilometers. Convert only at the UI boundary.
const KM_PER_MILE = 1.609344;

export const kmToMiles = (km) => Number(km) / KM_PER_MILE;

export const milesToKm = (miles) => {
    if (miles === '' || miles === null || miles === undefined) return null;
    return (Number(miles) * KM_PER_MILE).toFixed(2);
};

// Four decimal places retain the precision of the API's hundredths of a km
// when an existing value is opened and saved without changes.
export const kmToMilesInput = (km) => {
    if (km === '' || km === null || km === undefined) return km;
    return String(Number(kmToMiles(km).toFixed(4)));
};

export const formatMiles = (km) => kmToMiles(km).toLocaleString(undefined, {maximumFractionDigits: 2});
export const formatGoalValue = (value, metric) => metric === 'km'
    ? formatMiles(value)
    : Math.round(Number(value)).toLocaleString();
export const displayGoalUnit = (metric) => metric === 'km' ? 'mi' : metric;
