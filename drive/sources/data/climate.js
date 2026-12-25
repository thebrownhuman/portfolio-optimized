/**
 * What the player can pick in the options menu.
 * Values are the ones of Weather.js and DayCycles.js. What isn't listed keeps following its own course.
 */
export const weatherChoices = [
    { name: 'auto', label: 'Auto', values: {} },
    { name: 'clear', label: 'Clear', values: { temperature: 24, humidity: 0.3, electricField: 0, clouds: -0.6, wind: 0.2 } },
    { name: 'rain', label: 'Rain', values: { temperature: 14, humidity: 1, electricField: 0, clouds: 1, wind: 0.5 } },
    { name: 'storm', label: 'Storm', values: { temperature: 14, humidity: 1, electricField: 0.3, clouds: 1, wind: 1 } },
    { name: 'snow', label: 'Snow', values: { temperature: -12, humidity: 1, electricField: 0, clouds: 0.9, wind: 0.3 } },
]

export const timeChoices = [
    { name: 'auto', label: 'Auto', progress: null },
    { name: 'day', label: 'Day', progress: 0.05 },
    { name: 'dusk', label: 'Dusk', progress: 0.24 },
    { name: 'night', label: 'Night', progress: 0.45 },
    { name: 'dawn', label: 'Dawn', progress: 0.8 },
]
