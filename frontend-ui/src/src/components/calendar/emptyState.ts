/** Copy for the calendar's empty range: the period in view, and how to add an event. */
export function emptyStateCopy(view: string, filtersHiding: boolean): { title: string; description: string } {
  const period = view === 'Month' ? 'month' : view === 'Day' ? 'day' : view === 'Year' ? 'year' : 'week';
  return {
    title: `No events this ${period}`,
    description: filtersHiding
      ? 'Timelines or filters are hiding events. Clear them in the panel, or create a new one.'
      : 'Drag across the grid to add one.',
  };
}
