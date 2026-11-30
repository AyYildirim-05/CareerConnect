const { UserModel, ConversationModel, MessageModel } = require('../models');

const MAX_MESSAGE_LENGTH = 2000;

function validateBody(body) {
  if (typeof body !== 'string' || !body.trim())
    return 'Message cannot be empty.';
  if (body.trim().length > MAX_MESSAGE_LENGTH) {
    return `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`;
  }
  return null;
}

/** Load a conversation and make sure the caller is a participant (and hasn't deleted it). */
async function loadAuthorizedConversation(
  req,
  res,
  { allowDeleted = false } = {}
) {
  const conversation = await ConversationModel.findById(req.params.id);
  if (!conversation) {
    res.status(404).json({ error: 'Conversation not found.' });
    return null;
  }
  if (!conversation.participantIds.includes(req.user.id)) {
    res
      .status(403)
      .json({ error: 'You are not a participant in this conversation.' });
    return null;
  }
  if (
    !allowDeleted &&
    ConversationModel.isDeletedForUser(conversation, req.user.id)
  ) {
    res.status(404).json({ error: 'Conversation not found.' });
    return null;
  }
  return conversation;
}

/** Shape a conversation for the client from the caller's point of view. */
function toClientConversation(conversation, userId) {
  const otherId = conversation.participantIds.find((id) => id !== userId);
  const userClearedAt =
    conversation.clearedAt && conversation.clearedAt[userId];
  const hideLastMessage =
    Boolean(userClearedAt) &&
    Boolean(conversation.lastMessageAt) &&
    conversation.lastMessageAt <= userClearedAt;

  return {
    id: conversation.id,
    otherUser: { id: otherId, ...(conversation.participants[otherId] || {}) },
    lastMessage: hideLastMessage ? null : conversation.lastMessage,
    lastMessageAt: hideLastMessage ? null : conversation.lastMessageAt,
    unreadCount:
      (conversation.unreadCounts && conversation.unreadCounts[userId]) || 0,
    createdAt: conversation.created_at
  };
}

class MessageController {
  /** GET /api/conversations */
  static async listConversations(req, res) {
    try {
      const conversations = await ConversationModel.listForUser(req.user.id);
      return res.status(200).json({
        conversations: conversations.map((c) =>
          toClientConversation(c, req.user.id)
        )
      });
    } catch (error) {
      console.error('List conversations error:', error);
      return res.status(500).json({ error: 'Failed to load conversations.' });
    }
  }

  /**
   * POST /api/conversations
   * Body: { recipientEmail, message? }
   * Starts a thread (or returns/restores the existing one) and optionally sends the first message.
   */
  static async startConversation(req, res) {
    try {
      const { recipientEmail, message } = req.body;

      if (!recipientEmail || !recipientEmail.trim()) {
        return res.status(400).json({ error: 'Recipient email is required.' });
      }
      if (message !== undefined && message !== '') {
        const msgError = validateBody(message);
        if (msgError) return res.status(400).json({ error: msgError });
      }

      const sender = await UserModel.findById(req.user.id);
      const recipient = await UserModel.findByEmail(recipientEmail);
      if (!sender)
        return res.status(404).json({ error: 'Your account was not found.' });
      if (!recipient)
        return res
          .status(404)
          .json({ error: 'No user found with that email.' });
      if (recipient.id === sender.id) {
        return res.status(400).json({ error: 'You cannot message yourself.' });
      }

      let conversation = await ConversationModel.findBetween(
        sender.id,
        recipient.id
      );
      const created = !conversation;
      if (!conversation) {
        conversation = await ConversationModel.create(sender, recipient);
      } else if (ConversationModel.isDeletedForUser(conversation, sender.id)) {
        conversation = await ConversationModel.restoreForUser(
          conversation.id,
          sender.id
        );
      }

      if (message && message.trim()) {
        const saved = await MessageModel.create(conversation.id, {
          senderId: sender.id,
          body: message.trim()
        });
        await ConversationModel.recordMessage(conversation, saved);
        conversation = await ConversationModel.findById(conversation.id);
      }

      return res.status(created ? 201 : 200).json({
        conversation: toClientConversation(conversation, sender.id)
      });
    } catch (error) {
      console.error('Start conversation error:', error);
      return res.status(500).json({ error: 'Failed to start conversation.' });
    }
  }

  /** GET /api/conversations/:id/messages?after=<ISO timestamp> */
  static async getMessages(req, res) {
    try {
      const conversation = await loadAuthorizedConversation(req, res);
      if (!conversation) return;

      const clearedAt =
        conversation.clearedAt && conversation.clearedAt[req.user.id];
      const messages = await MessageModel.list(conversation.id, {
        after: req.query.after,
        clearedAt
      });
      await ConversationModel.markRead(conversation.id, req.user.id);

      return res.status(200).json({ messages });
    } catch (error) {
      console.error('Get messages error:', error);
      return res.status(500).json({ error: 'Failed to load messages.' });
    }
  }

  /** POST /api/conversations/:id/messages  Body: { body } */
  static async sendMessage(req, res) {
    try {
      const conversation = await loadAuthorizedConversation(req, res);
      if (!conversation) return;

      const error = validateBody(req.body.body);
      if (error) return res.status(400).json({ error });

      const message = await MessageModel.create(conversation.id, {
        senderId: req.user.id,
        body: req.body.body.trim()
      });
      await ConversationModel.recordMessage(conversation, message);

      return res.status(201).json({ message });
    } catch (error) {
      console.error('Send message error:', error);
      return res.status(500).json({ error: 'Failed to send message.' });
    }
  }

  /**
   * DELETE /api/conversations/:id
   * Soft-deletes the thread for the caller (keeping the other participant's logs intact),
   * or permanently purges the conversation + messages subcollection from Firestore once all
   * participants have deleted it.
   */
  static async deleteConversation(req, res) {
    try {
      const conversation = await loadAuthorizedConversation(req, res);
      if (!conversation) return;

      const result = await ConversationModel.deleteForUser(
        conversation.id,
        req.user.id
      );

      return res.status(200).json({
        message: result.purged
          ? 'Conversation and all messages were permanently deleted.'
          : 'Conversation removed from your chat history.',
        conversationId: result.conversationId,
        purged: result.purged,
        deletedMessagesCount: result.deletedMessagesCount
      });
    } catch (error) {
      console.error('Delete conversation error:', error);
      return res.status(500).json({ error: 'Failed to delete conversation.' });
    }
  }

  /**
   * DELETE /api/conversations
   * Clears all visible conversations for the caller in batch, permanently purging
   * any threads (and their message subcollections) that all participants have deleted.
   */
  static async clearHistory(req, res) {
    try {
      const result = await ConversationModel.clearHistoryForUser(req.user.id);

      return res.status(200).json({
        message:
          result.clearedCount === 0
            ? 'Your chat history is already empty.'
            : `Cleared ${result.clearedCount} conversation${result.clearedCount === 1 ? '' : 's'} from your chat history.`,
        ...result
      });
    } catch (error) {
      console.error('Clear conversation history error:', error);
      return res
        .status(500)
        .json({ error: 'Failed to clear conversation history.' });
    }
  }
}

module.exports = MessageController;
