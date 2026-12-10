import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { classNoticeLabel, classNoticeTitle, trainerColumns, type NoticeWhere } from "@shared/plainsClassNotice";
import { glass, gold } from "../palette";

export const ClassNotice = ({ where, style }: { where: NoticeWhere; style?: StyleProp<ViewStyle> }) => (
  <View pointerEvents="none" style={[styles.card, style]} accessible accessibilityRole="text" accessibilityLabel={classNoticeLabel(where)} testID="class-notice">
    <Text style={styles.title} numberOfLines={2} testID="class-notice-title">
      {classNoticeTitle(where)}
    </Text>
    <View style={styles.columns}>
      {trainerColumns().map((column) => (
        <View key={column.place} style={styles.column} testID={`class-notice-${column.place}`}>
          <Text style={styles.place}>{column.place}</Text>
          {column.trainers.map((trainer) => (
            <Text key={trainer} style={styles.line} numberOfLines={1}>
              {trainer}
            </Text>
          ))}
        </View>
      ))}
    </View>
  </View>
);

const styles = StyleSheet.create({
  card: { alignItems: "center", gap: 2, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: glass.panel, borderWidth: 1, borderColor: gold.light },
  title: { color: gold.light, fontSize: 12, fontWeight: "800", textAlign: "center" },
  columns: { flexDirection: "row", gap: 14 },
  column: { alignItems: "flex-start" },
  place: { color: glass.muted, fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 },
  line: { color: glass.text, fontSize: 11, fontWeight: "700" },
});
