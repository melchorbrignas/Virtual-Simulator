import { jsPDF } from 'jspdf';
import {
  EvaluationMetrics,
  FailureState,
  StudentRecord,
  TrafficVessel,
  TrainingModule,
  TrainingObjective,
  VesselState,
} from '../types/maritime';
import { signedAngleDiffDeg } from './shipPhysics';

export function evaluateObjectiveProgress(
  module: TrainingModule,
  own: VesselState,
  traffic: TrafficVessel[],
  failures: FailureState,
  metrics: EvaluationMetrics,
  prevObjectives: TrainingObjective[],
  vhfContactedPort: boolean,
  vhfAlertedUrgency: boolean,
  usedAstern: boolean,
  usedBowThruster: boolean,
  steeringRestored: boolean
): TrainingObjective[] {
  return prevObjectives.map((obj) => {
    if (obj.completed) return obj;
    let done = false;
    let pct = obj.progressPct;

    switch (obj.id) {
      case 'inspect_radar':
      case 'radar_cpa':
        done = metrics.instrumentsOpened.radar;
        pct = done ? 100 : 0;
        break;
      case 'inspect_ecdis':
        done = metrics.instrumentsOpened.ecdis;
        pct = done ? 100 : 0;
        break;
      case 'check_ais':
        done = metrics.instrumentsOpened.ais || metrics.instrumentsOpened.radar;
        pct = done ? 100 : 0;
        break;
      case 'helm_turn': {
        const diff = Math.abs(signedAngleDiffDeg(20, own.headingDeg));
        pct = Math.max(0, Math.min(100, Math.round((1 - diff / 25) * 100)));
        done = diff <= 5;
        break;
      }
      case 'steady_045': {
        const diff = Math.abs(signedAngleDiffDeg(45, own.headingDeg));
        pct = Math.max(0, Math.min(100, Math.round((1 - diff / 45) * 100)));
        done = diff <= 5 && Math.abs(own.rotDegPerMin) < 12;
        break;
      }
      case 'telegraph_adj':
        done = own.telegraphOrder >= 3;
        pct = Math.min(100, Math.max(0, (own.telegraphOrder / 3) * 100));
        break;
      case 'use_astern':
        done = usedAstern && Math.abs(own.stwKnots) < 3.0;
        pct = usedAstern ? 70 : 20;
        break;
      case 'bow_thruster':
        done = usedBowThruster;
        pct = done ? 100 : 0;
        break;
      case 'reach_wp1':
      case 'coastal_wp1': {
        const wp = module.waypoints[0];
        if (wp) {
          const d = Math.hypot(wp.x - own.x, wp.z - own.z);
          pct = Math.max(0, Math.min(100, Math.round((1 - d / 1400) * 100)));
          done = d <= 220 && own.depthUnderKeelM > 2.0;
        }
        break;
      }
      case 'reach_wp2':
      case 'coastal_wp2': {
        const wp = module.waypoints[1];
        if (wp) {
          const d = Math.hypot(wp.x - own.x, wp.z - own.z);
          pct = Math.max(0, Math.min(100, Math.round((1 - d / 2600) * 100)));
          done = d <= 220;
        }
        break;
      }
      case 'keep_xte':
        done = own.simTimeSec > 25 && Math.abs(own.crossTrackErrorM) <= 180;
        pct = Math.abs(own.crossTrackErrorM) <= 180 ? 85 : 30;
        break;
      case 'vhf_port':
        done = vhfContactedPort;
        pct = done ? 100 : 0;
        break;
      case 'pilot_speed':
        done = own.sogKnots <= 7.0 && own.z < -1200;
        pct = own.sogKnots <= 7.0 ? 80 : 35;
        break;
      case 'enter_basin': {
        const wp = module.waypoints[2];
        if (wp) {
          const d = Math.hypot(wp.x - own.x, wp.z - own.z);
          pct = Math.max(0, Math.min(100, Math.round((1 - d / 3600) * 100)));
          done = d <= 260;
        }
        break;
      }
      case 'bold_starboard':
        done = own.headingDeg >= 25 && own.headingDeg <= 140;
        pct = Math.min(100, Math.round((own.headingDeg / 25) * 100));
        break;
      case 'safe_cpa': {
        const minCpa = traffic.reduce((m, t) => Math.min(m, t.cpaNm), 99);
        done = own.simTimeSec > 30 && minCpa > 0.3;
        pct = minCpa > 0.3 ? 90 : 20;
        break;
      }
      case 'nav_lights':
        done = own.navLightsOn;
        pct = done ? 100 : 0;
        break;
      case 'sound_foghorn':
        done = metrics.soundSignalsUsed > 0;
        pct = done ? 100 : 0;
        break;
      case 'safe_speed':
        done = own.sogKnots <= 8.0 && own.simTimeSec > 15;
        pct = own.sogKnots <= 8.0 ? 100 : 40;
        break;
      case 'slow_emergency':
        done = own.telegraphOrder <= 1;
        pct = done ? 100 : 25;
        break;
      case 'vhf_urgency':
        done = vhfAlertedUrgency;
        pct = done ? 100 : 0;
        break;
      case 'restore_steering':
        done = !failures.steeringFailure && steeringRestored;
        pct = done ? 100 : 20;
        break;
    }

    return {
      ...obj,
      completed: done,
      progressPct: done ? 100 : pct,
    };
  });
}

export function exportTrainingReportPdf(record: StudentRecord) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  doc.setFillColor(10, 22, 40);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('UCMETC FULL SIMULATOR — MARITIME TRAINING REPORT', 15, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Full Mission Ship Bridge Simulator Evaluation Summary', 15, 24);

  doc.setTextColor(20, 30, 45);
  doc.setFontSize(11);
  let y = 46;

  const addRow = (label: string, val: string) => {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 15, y);
    doc.setFont('helvetica', 'normal');
    doc.text(val, 68, y);
    y += 7;
  };

  addRow('Student Name:', record.studentName);
  addRow('Student ID:', record.studentId);
  addRow('Training Module:', `${record.moduleTitle}`);
  addRow('Simulation Date:', new Date(record.dateIso).toLocaleString());
  addRow('Duration:', `${Math.floor(record.durationSec / 60)}m ${Math.round(record.durationSec % 60)}s`);
  addRow('Objectives Completed:', `${record.completedObjectives} / ${record.totalObjectives}`);
  addRow('Overall Score:', `${record.overallScore} / 100`);

  y += 4;
  doc.setDrawColor(200, 210, 220);
  doc.line(15, y, 195, y);
  y += 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Mistakes & Risk Observations', 15, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const items = record.mistakes.length > 0 ? record.mistakes : ['No critical navigation or COLREG infractions recorded.'];
  for (const m of items) {
    const lines = doc.splitTextToSize(`• ${m}`, 175);
    doc.text(lines, 17, y);
    y += lines.length * 5.5;
  }

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Automated Bridge Observations', 15, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const obsList = record.observations.length > 0 ? record.observations : ['Standard watchkeeping maintained throughout exercise.'];
  for (const o of obsList) {
    const lines = doc.splitTextToSize(`• ${o}`, 175);
    doc.text(lines, 17, y);
    y += lines.length * 5.5;
  }

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Instructor Remarks', 15, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const remarkLines = doc.splitTextToSize(
    record.instructorRemarks || 'Satisfactory completion of bridge watchkeeping objectives.',
    175
  );
  doc.text(remarkLines, 15, y);

  doc.save(`MeridianBridge_Report_${record.studentId}_MOD${record.moduleId}.pdf`);
}
