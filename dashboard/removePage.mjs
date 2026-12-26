// Each display needs a destination for navigation and automatic rotation.
export function removePage(data, id) {
  const target = data.boards.find((page) => page.id === id);
  if (!target) return null;
  const siblings = data.boards.filter(
    (page) => page.display === target.display,
  );
  const index = siblings.indexOf(target);
  const neighbor = siblings[index + 1] ?? siblings[index - 1];
  if (!neighbor) return null;
  const displays = data.displays.map((display) => {
    if (display.id !== target.display) return display;
    if (display.schedule)
      return {
        ...display,
        schedule: display.schedule.filter((row) => row.page !== id),
      };
    if (!display.starts) return display;
    const starts = Object.fromEntries(
      Object.entries(display.starts).filter(([, page]) => page !== id),
    );
    return { ...display, starts };
  });
  return {
    next: {
      ...data,
      displays,
      boards: data.boards.filter((page) => page.id !== id),
    },
    neighbor: neighbor.id,
  };
}
