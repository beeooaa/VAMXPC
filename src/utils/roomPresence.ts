import { InterpretationRoom } from '../types/vamx';

export function getRoomOnlineCount(room: InterpretationRoom): number {
  const onlineMembers = (room.members || []).filter(member => member.online);
  const trackedGuests = onlineMembers.filter(member => member.id.startsWith('guest-')).length;
  return onlineMembers.length + Math.max(0, (room.activeAudienceCount || 0) - trackedGuests);
}
