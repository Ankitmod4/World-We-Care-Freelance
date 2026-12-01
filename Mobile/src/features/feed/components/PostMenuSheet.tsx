import { Alert, View } from "react-native";
import { useTheme } from "@/theme";
import { GlassSurface, ListRow, Sheet } from "@/ui";
import type { Feed } from "@/types/api-types";

/**
 * The ⋯ menu (web: a small popover with danger-coloured items).
 * Your own post: Delete (confirmed). Someone else's: Report, Block.
 * On an anonymous post the block row never names the author.
 */
export function PostMenuSheet({
  post,
  onClose,
  onDelete,
  onReport,
  onBlock,
}: {
  post: Feed.FeedPost | null;
  onClose: () => void;
  onDelete: (post: Feed.FeedPost) => void;
  onReport: (post: Feed.FeedPost) => void;
  onBlock: (post: Feed.FeedPost) => void;
}) {
  const { spacing } = useTheme();
  if (!post) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;

  const who = post.isAnonymous ? "this member" : post.authorName;

  const confirmDelete = () => {
    onClose();
    Alert.alert("Delete this post?", "It will be removed for everyone. This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => onDelete(post) },
    ]);
  };

  const confirmBlock = () => {
    onClose();
    Alert.alert(`Block ${who}?`, "You won't see their posts, comments or messages. They aren't told.", [
      { text: "Cancel", style: "cancel" },
      { text: "Block", style: "destructive", onPress: () => onBlock(post) },
    ]);
  };

  return (
    <Sheet visible={!!post} onClose={onClose}>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        <GlassSurface padding={0} flat variant="strong">
          {post.isOwn ? (
            <ListRow icon="trash" title="Delete post" danger onPress={confirmDelete} chevron={false} />
          ) : (
            <>
              <ListRow
                icon="flag"
                title="Report post"
                subtitle="Sent to the moderators, not the author"
                danger
                chevron={false}
                onPress={() => {
                  onClose();
                  onReport(post);
                }}
              />
              {post.authorId ? (
                <ListRow icon="block" title={`Block ${who}`} danger divider chevron={false} onPress={confirmBlock} />
              ) : null}
            </>
          )}
        </GlassSurface>
      </View>
    </Sheet>
  );
}
