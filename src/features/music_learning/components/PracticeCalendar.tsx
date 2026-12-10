import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { DayStat } from '../domain/types';

function localToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function PracticeCalendar({ days }: { days: DayStat[] }) {
  const byDate = new Map(days.map((day) => [day.localDate, day]));
  const today = localToday();
  const dates = Array.from({ length: 84 }, (_, index) => addDays(today, index - 83));
  const max = Math.max(1, ...days.map((day) => day.practiceMs));

  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>
        Last 12 weeks
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 0.5, maxWidth: 420 }}>
        {dates.map((date) => {
          const day = byDate.get(date);
          const intensity = day ? Math.max(0.15, day.practiceMs / max) : 0;
          return (
            <Box
              key={date}
              title={day ? `${date}: ${Math.round(day.practiceMs / 60_000)} min` : `${date}: no practice`}
              sx={{
                aspectRatio: '1',
                borderRadius: 0.5,
                bgcolor: day ? 'primary.main' : 'action.hover',
                opacity: day ? intensity : 0.35,
              }}
            />
          );
        })}
      </Box>
    </Box>
  );
}
