import { InterpretationRoom, RoleType, SpeakerRequest } from '../types/vamx';

export function getPendingSpeakerRequests(room: InterpretationRoom | null | undefined): SpeakerRequest[] {
  if (!room?.speakerRequests) return [];
  return room.speakerRequests.filter((r) => r.status === 'pending');
}

export function getActiveRemoteSpeaker(room: InterpretationRoom | null | undefined): {
  memberId?: string;
  name: string;
  online: boolean;
} | null {
  if (!room) return null;
  const approvedReq = (room.speakerRequests || []).find((r) => r.status === 'approved');
  const member = (room.members || []).find(
    (m) =>
      (room.activeSpeakerId && m.id === room.activeSpeakerId && m.role !== '主持人') ||
      (approvedReq &&
        ((approvedReq.memberId && m.id === approvedReq.memberId) ||
          m.name === approvedReq.requesterName))
  );
  if (!approvedReq && !member) return null;
  return {
    memberId: member?.id || approvedReq?.memberId,
    name: member?.name || approvedReq?.requesterName || '远程发言人',
    online: member ? member.online : true,
  };
}

export function approveSpeakerRequestInRoom(
  prev: InterpretationRoom,
  req: SpeakerRequest
): InterpretationRoom {
  const targetMemberId = req.memberId || `mem-${Date.now()}`;
  const hasMatched = prev.members.some(
    (m) => (req.memberId && m.id === req.memberId) || m.name === req.requesterName
  );
  const updatedMembers = prev.members.map((m) => {
    if ((req.memberId && m.id === req.memberId) || m.name === req.requesterName) {
      return {
        ...m,
        role: (m.role === '主持人' ? '主持人' : '发言人') as RoleType,
        online: true,
        micReady: true,
      };
    }
    if (m.role === '发言人') {
      return { ...m, role: '听众' as RoleType };
    }
    return m;
  });
  const finalMembers = hasMatched
    ? updatedMembers
    : [
        ...updatedMembers,
        {
          id: targetMemberId,
          name: req.requesterName,
          role: '发言人' as RoleType,
          orgId: prev.orgId,
          online: true,
          micReady: true,
          network: req.network,
          device: '远程参会端麦克风',
        },
      ];
  const matched = finalMembers.find(
    (m) => (req.memberId && m.id === req.memberId) || m.name === req.requesterName
  );
  return {
    ...prev,
    activeSpeakerId: matched?.id || targetMemberId,
    members: finalMembers,
    speakerRequests: (prev.speakerRequests || []).map((r) => {
      if (r.id === req.id) return { ...r, status: 'approved' as const };
      if (r.status === 'approved') return { ...r, status: 'ended' as const };
      return r;
    }),
    updatedAt: Date.now(),
  };
}

export function rejectSpeakerRequestInRoom(
  prev: InterpretationRoom,
  reqId: string
): InterpretationRoom {
  return {
    ...prev,
    speakerRequests: (prev.speakerRequests || []).map((r) =>
      r.id === reqId ? { ...r, status: 'rejected' as const } : r
    ),
    updatedAt: Date.now(),
  };
}

export function endRemoteSpeakerInRoom(prev: InterpretationRoom): InterpretationRoom {
  const host = prev.members.find((m) => m.role === '主持人');
  const activeReq = (prev.speakerRequests || []).find((r) => r.status === 'approved');
  return {
    ...prev,
    activeSpeakerId: !prev.humanInterpretationEnabled ? host?.id || '' : '',
    members: prev.members.map((m) => {
      const isRemote =
        (activeReq && ((activeReq.memberId && m.id === activeReq.memberId) || m.name === activeReq.requesterName)) ||
        (m.role === '发言人' && host && m.id !== host.id);
      if (isRemote) {
        return { ...m, role: '听众' as RoleType, micReady: false };
      }
      return m;
    }),
    speakerRequests: (prev.speakerRequests || []).map((r) =>
      r.status === 'approved' ? { ...r, status: 'ended' as const } : r
    ),
    updatedAt: Date.now(),
  };
}
