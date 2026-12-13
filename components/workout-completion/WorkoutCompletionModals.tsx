import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../src/theme';

interface WorkoutCompletionModalsProps {
  patternModalVisible: boolean;
  setPatternModalVisible: (visible: boolean) => void;
  onShare: (pattern: 'A' | 'B' | 'C') => void;
  t: (key: string) => string;
}

export const WorkoutCompletionModals: React.FC<WorkoutCompletionModalsProps> = ({
  patternModalVisible,
  setPatternModalVisible,
  onShare,
  t,
}) => {
  const { colors } = useAppTheme();

  return (
    <>
      {/* Pattern Selection Modal */}
      <Modal
        visible={patternModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setPatternModalVisible(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setPatternModalVisible(false)}>
          <Pressable
            style={[styles.bottomSheetContent, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('ui.share_modal.title')}</Text>
            
            <TouchableOpacity style={[styles.patternOption, { borderColor: colors.border }]} onPress={() => onShare('A')}>
              <View style={styles.patternIconCircle}>
                <Ionicons name="sparkles" size={24} color="#ffd700" />
              </View>
              <View style={styles.patternTextContainer}>
                <Text style={[styles.patternName, { color: colors.text }]}>{t('ui.share_modal.pattern_a_name')}</Text>
                <Text style={[styles.patternDesc, { color: colors.textMuted }]}>{t('ui.share_modal.pattern_a_desc')}</Text>
              </View>
            </TouchableOpacity>
 
            <TouchableOpacity style={[styles.patternOption, { borderColor: colors.border }]} onPress={() => onShare('B')}>
              <View style={styles.patternIconCircle}>
                <Ionicons name="list" size={24} color={colors.primary} />
              </View>
              <View style={styles.patternTextContainer}>
                <Text style={[styles.patternName, { color: colors.text }]}>{t('ui.share_modal.pattern_b_name')}</Text>
                <Text style={[styles.patternDesc, { color: colors.textMuted }]}>{t('ui.share_modal.pattern_b_desc')}</Text>
              </View>
            </TouchableOpacity>
 
            <TouchableOpacity style={[styles.patternOption, { borderColor: colors.border }]} onPress={() => onShare('C')}>
              <View style={styles.patternIconCircle}>
                <Ionicons name="stats-chart" size={24} color={colors.success} />
              </View>
              <View style={styles.patternTextContainer}>
                <Text style={[styles.patternName, { color: colors.text }]}>{t('ui.share_modal.pattern_c_name')}</Text>
                <Text style={[styles.patternDesc, { color: colors.textMuted }]}>{t('ui.share_modal.pattern_c_desc')}</Text>
              </View>
            </TouchableOpacity>
 
            <TouchableOpacity 
              style={[styles.cancelButton, { borderColor: colors.border }]} 
              onPress={() => setPatternModalVisible(false)}
            >
              <Text style={[styles.cancelButtonText, { color: colors.text }]}>{t('ui.common.cancel')}</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  bottomSheetContent: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 24,
    paddingBottom: 32,
    borderWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 24,
    textAlign: 'center',
  },
  patternOption: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.03)',
    marginBottom: 10,
  },
  patternIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  patternTextContainer: {
    flex: 1,
  },
  patternName: {
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  patternDesc: {
    fontSize: 12,
  },
  cancelButton: {
    marginTop: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: 'bold',
  },
});
