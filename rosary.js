function getEasterDate(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function addDays(date, days) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

function stripTime(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function getFirstSundayOfAdvent(year) {
  const christmas = new Date(year, 11, 25);
  const dow = christmas.getDay();
  const fourthSunday = addDays(christmas, dow === 0 ? -7 : -dow);
  return addDays(fourthSunday, -21);
}

function getBaptismOfTheLord(year) {
  const epiphany = new Date(year, 0, 6);
  const dow = epiphany.getDay();
  const daysToNextSunday = dow === 0 ? 7 : 7 - dow;
  return addDays(epiphany, daysToNextSunday);
}

function getLiturgicalInfo(inputDate) {
  const d = stripTime(inputDate);
  const y = d.getFullYear();
  const m = d.getMonth();
  const day = d.getDate();
  const dow = d.getDay();

  const easter = getEasterDate(y);
  const ashWednesday = addDays(easter, -46);
  const palmSunday = addDays(easter, -7);
  const goodFriday = addDays(easter, -2);
  const ascension = addDays(easter, 39);
  const pentecost = addDays(easter, 49);
  const adventStart = getFirstSundayOfAdvent(y);
  const christmas = new Date(y, 11, 25);
  const baptism = getBaptismOfTheLord(y);

  let season = "Ordinary Time";
  if (d >= adventStart && d < christmas) {
    season = "Advent";
  } else if (d >= christmas || d <= baptism) {
    season = "Christmas";
  } else if (d >= ashWednesday && d < easter) {
    season = d >= palmSunday ? "Holy Week" : "Lent";
  } else if (d >= easter && d <= pentecost) {
    season = "Easter";
  }

  const sameDay = (a, b) => a.getTime() === b.getTime();
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayName = dayNames[dow];

  if (m === 11 && day === 25) return { key: "joyful", season, reason: "Solemnity of Christmas" };
  if (m === 2 && day === 25) return { key: "joyful", season, reason: "Solemnity of the Annunciation" };
  if (sameDay(d, goodFriday)) return { key: "sorrowful", season, reason: "Good Friday" };
  if (sameDay(d, easter)) return { key: "glorious", season, reason: "Easter Sunday" };
  if (sameDay(d, ascension)) return { key: "glorious", season, reason: "Ascension of the Lord" };
  if (m === 7 && day === 15) return { key: "glorious", season, reason: "Solemnity of the Assumption" };
  if (m === 10 && day === 1) return { key: "glorious", season, reason: "Solemnity of All Saints" };

  if (season === "Holy Week") {
    return { key: "sorrowful", season, reason: `${dayName} of Holy Week` };
  }
  if (dow === 0) {
    if (season === "Advent" || season === "Christmas") {
      return { key: "joyful", season, reason: `Sunday of ${season}` };
    }
    if (season === "Lent") {
      return { key: "sorrowful", season, reason: "Sunday of Lent" };
    }
    return { key: "glorious", season, reason: season === "Easter" ? "Sunday of Easter" : "Sunday in Ordinary Time" };
  }

  const weekdayMap = {
    1: "joyful",
    2: "sorrowful",
    3: "glorious",
    4: "luminous",
    5: "sorrowful",
    6: "joyful",
  };
  return {
    key: weekdayMap[dow],
    season,
    reason: `${dayName} in ${season}`,
  };
}
