import type { Request, Response } from 'express';
import {
  cancelFriendRequest,
  getFriendLists,
  getFriendProfile,
  getFriendsOverview,
  removeFriend,
  respondToFriendRequest,
  sendFriendRequest,
} from '../services/friend.service';
import { asyncHandler, parseBody } from '../utils/controller-helpers';
import { friendRequestSchema, friendRespondSchema } from '../utils/validators';

export const listFriendsHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getFriendsOverview(req.user!.id));
});

export const sendFriendRequestHandler = asyncHandler(async (req: Request, res: Response) => {
  const body = parseBody(friendRequestSchema, req.body);
  await sendFriendRequest(req.user!.id, body.username);
  res.status(201).json({ ok: true });
});

export const respondFriendRequestHandler = asyncHandler(async (req: Request, res: Response) => {
  const body = parseBody(friendRespondSchema, req.body);
  await respondToFriendRequest(req.user!.id, req.params.id, body.accept);
  res.json({ ok: true });
});

export const cancelFriendRequestHandler = asyncHandler(async (req: Request, res: Response) => {
  await cancelFriendRequest(req.user!.id, req.params.id);
  res.status(204).end();
});

export const removeFriendHandler = asyncHandler(async (req: Request, res: Response) => {
  await removeFriend(req.user!.id, req.params.userId);
  res.status(204).end();
});

export const getFriendProfileHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getFriendProfile(req.user!.id, req.params.userId));
});

export const listFriendListsHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getFriendLists(req.user!.id, req.params.userId));
});
