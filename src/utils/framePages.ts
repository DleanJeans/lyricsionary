// How many pages a web iframe has shown since its address was set: each load is one more page,
// except the load that follows going back, which is one fewer. Back has a page to return to above 1
export const nextFramePageCount = (count: number, wentBack: boolean) => Math.max(1, count + (wentBack ? -1 : 1));
