import { useEffect, useState } from 'react';
import { isoDate } from '../../utils/format.js';

// Today's date and the minutes since midnight on the reader's clock, updated every half minute
// for Now markers and "today".
export default function useNow() {
  const [date, setDate] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setDate(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  return { today: isoDate(date), minutes: date.getHours() * 60 + date.getMinutes() };
}
