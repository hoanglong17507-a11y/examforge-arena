'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  FolderKanban,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useSafeLiveQuery } from '@/lib/db/hooks';
import {
  ALL_COURSES_ID,
  bulkAssignDocumentsToCourse,
  COURSE_COLOR_PRESETS,
  createCourse,
  deleteCourse,
  getActiveCourses,
  normalizeActiveCourseId,
  UNASSIGNED_COURSE_ID,
  updateCourse,
} from '@/lib/engine/courseManager';
import { getDaysUntilExam } from '@/lib/engine/srsEngine';
import { useArena } from '@/components/providers/ArenaProvider';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { soundEngine } from '@/lib/audio/soundEngine';
import type { CourseRecord } from '@/types/arena';

interface CourseSwitcherBarProps {
  compact?: boolean;
}

export function CourseSwitcherBar({ compact = false }: CourseSwitcherBarProps) {
  const { activeCourseId, setActiveCourseId } = useArena();
  const userStats = useSafeLiveQuery(
    () => db.userStats.get('singleton'),
    [],
    undefined
  );
  const documents = useSafeLiveQuery(() => db.documents.toArray(), [], []);

  const [mounted, setMounted] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseRecord | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [colorInput, setColorInput] = useState<string>(COURSE_COLOR_PRESETS[0]);
  const [examDateInput, setExamDateInput] = useState('');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEscapeKey(modalOpen && !busy, () => setModalOpen(false));

  const courses = useMemo(() => getActiveCourses(userStats), [userStats]);
  const courseIdSet = useMemo(
    () => new Set(courses.map((c) => c.id)),
    [courses]
  );

  const normalizedCourseId = useMemo(
    () => normalizeActiveCourseId(activeCourseId, courses),
    [activeCourseId, courses]
  );

  useEffect(() => {
    if (
      activeCourseId !== ALL_COURSES_ID &&
      activeCourseId !== normalizedCourseId
    ) {
      setActiveCourseId(normalizedCourseId);
    }
  }, [activeCourseId, normalizedCourseId, setActiveCourseId]);

  const unassignedDocs = useMemo(
    () =>
      documents.filter((d) => !d.courseId || !courseIdSet.has(d.courseId)),
    [documents, courseIdSet]
  );

  const docCountByCourse = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      if (d.courseId && courseIdSet.has(d.courseId)) {
        map.set(d.courseId, (map.get(d.courseId) ?? 0) + 1);
      }
    }
    return map;
  }, [documents, courseIdSet]);

  const openCreateModal = () => {
    soundEngine.playClick();
    setEditingCourse(null);
    setNameInput('');
    setColorInput(
      COURSE_COLOR_PRESETS[courses.length % COURSE_COLOR_PRESETS.length]
    );
    setExamDateInput('');
    setSelectedDocIds([]);
    setConfirmDeleteId(null);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditCourse = (course: CourseRecord) => {
    soundEngine.playClick();
    setEditingCourse(course);
    setNameInput(course.name);
    setColorInput(course.color);
    setExamDateInput(course.examDate ?? '');
    setSelectedDocIds(
      documents.filter((d) => d.courseId === course.id).map((d) => d.id)
    );
    setConfirmDeleteId(null);
    setErrorMsg(null);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setErrorMsg('Vui lòng nhập tên môn học.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      if (editingCourse) {
        await updateCourse(editingCourse.id, {
          name: nameInput.trim(),
          color: colorInput,
          examDate: examDateInput,
        });
        const previouslyAssigned = documents
          .filter((d) => d.courseId === editingCourse.id)
          .map((d) => d.id);
        const toAdd = selectedDocIds.filter(
          (id) => !previouslyAssigned.includes(id)
        );
        const toRemove = previouslyAssigned.filter(
          (id) => !selectedDocIds.includes(id)
        );
        if (toAdd.length > 0) {
          await bulkAssignDocumentsToCourse(toAdd, editingCourse.id);
        }
        if (toRemove.length > 0) {
          await bulkAssignDocumentsToCourse(toRemove, null);
        }
        setEditingCourse(null);
        setNameInput('');
        setExamDateInput('');
        setSelectedDocIds([]);
      } else {
        const created = await createCourse({
          name: nameInput.trim(),
          color: colorInput,
          examDate: examDateInput || undefined,
        });
        if (selectedDocIds.length > 0) {
          await bulkAssignDocumentsToCourse(selectedDocIds, created.id);
        }
        setActiveCourseId(created.id);
        setNameInput('');
        setExamDateInput('');
        setSelectedDocIds([]);
      }
      soundEngine.playCorrect(1);
    } catch (err) {
      soundEngine.playWrong();
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu môn học.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    if (confirmDeleteId !== courseId) {
      soundEngine.playClick();
      setConfirmDeleteId(courseId);
      return;
    }
    setBusy(true);
    try {
      await deleteCourse(courseId);
      if (normalizedCourseId === courseId) {
        setActiveCourseId(ALL_COURSES_ID);
      }
      if (editingCourse?.id === courseId) {
        setEditingCourse(null);
      }
      setConfirmDeleteId(null);
      soundEngine.playClick();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section
        aria-label="Chọn môn học"
        data-testid="course-switcher-bar"
        className={`rounded-2xl border-2 border-[#18181B] bg-white shadow-tactile-sm ${
          compact ? 'px-3 py-2.5' : 'px-4 py-3'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="hidden shrink-0 items-center gap-1 pr-1 text-[11px] font-black uppercase tracking-wide text-[#52525B] sm:inline-flex">
              <GraduationCap className="h-3.5 w-3.5 text-[#2563EB]" />
              Môn học:
            </span>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveCourseId(ALL_COURSES_ID);
              }}
              data-testid="course-chip-all"
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 py-1.5 text-xs font-black transition ${
                normalizedCourseId === ALL_COURSES_ID
                  ? 'border-[#18181B] bg-[#18181B] text-white shadow-tactile-sm'
                  : 'border-[#D4D4D8] bg-[#FFFDF7] text-[#18181B] hover:border-[#18181B]'
              }`}
            >
              <span>Tất cả môn</span>
              <span className="font-mono text-[10px] opacity-80">
                ({documents.length})
              </span>
            </button>

            {courses.map((course) => {
              const active = normalizedCourseId === course.id;
              const days = mounted ? getDaysUntilExam(course.examDate) : null;
              const count = docCountByCourse.get(course.id) ?? 0;

              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveCourseId(course.id);
                  }}
                  data-testid={`course-chip-${course.id}`}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 py-1.5 text-xs font-black transition ${
                    active
                      ? 'border-[#18181B] bg-[#EFF6FF] text-[#18181B] shadow-tactile-sm ring-2 ring-[#2563EB]/30'
                      : 'border-[#D4D4D8] bg-white text-[#18181B] hover:border-[#18181B]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#18181B]"
                    style={{ backgroundColor: course.color }}
                  />
                  <span>{course.name}</span>
                  <span className="font-mono text-[10px] text-[#52525B]">
                    ({count})
                  </span>
                  {days !== null ? (
                    <span
                      className={`rounded-md border border-[#18181B] px-1.5 py-0.5 font-mono text-[10px] font-black ${
                        days <= 3
                          ? 'bg-[#F43F5E] text-white'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {days > 0 ? `${days}n` : days === 0 ? 'Thi!' : 'Qua'}
                    </span>
                  ) : null}
                </button>
              );
            })}

            {unassignedDocs.length > 0 && courses.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActiveCourseId(UNASSIGNED_COURSE_ID);
                }}
                data-testid="course-chip-unassigned"
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition ${
                  normalizedCourseId === UNASSIGNED_COURSE_ID
                    ? 'border-[#18181B] bg-[#FEF3C7] text-[#92400E] shadow-tactile-sm'
                    : 'border-dashed border-[#A1A1AA] bg-[#FFFDF7] text-[#52525B] hover:border-[#18181B]'
                }`}
              >
                <span>Chưa phân môn ({unassignedDocs.length})</span>
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            data-testid="open-course-manager-btn"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-1.5 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Môn học</span>
          </button>
        </div>
      </section>

      {/* Course Management Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/65 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Quản lý Môn Học và Lịch Thi"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#18181B] bg-[#FFFDF7] shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-white px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] text-[#18181B] shadow-tactile-sm">
                  <FolderKanban className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-black text-[#18181B]">
                    Quản Lý Môn Học &amp; Lịch Thi Riêng
                  </h2>
                  <p className="text-[11px] font-medium text-[#52525B]">
                    Mỗi môn có màu sắc &amp; ngày thi riêng · Tự đồng bộ Cloud
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModalOpen(false)}
                aria-label="Đóng quản lý môn học"
                className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B] hover:bg-[#F4F4F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Create / Edit Course Form */}
              <form
                onSubmit={(e) => void handleSaveCourse(e)}
                className="space-y-3 rounded-2xl border-2 border-[#18181B] bg-white p-4 shadow-tactile-sm"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wide text-[#2563EB]">
                    {editingCourse
                      ? `Chỉnh sửa môn: ${editingCourse.name}`
                      : 'Tạo môn học mới'}
                  </h3>
                  {editingCourse ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCourse(null);
                        setNameInput('');
                        setExamDateInput('');
                        setSelectedDocIds([]);
                      }}
                      className="text-xs font-bold text-[#52525B] hover:text-[#18181B]"
                    >
                      Hủy sửa
                    </button>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <label className="mb-1 block text-[11px] font-bold text-[#52525B]">
                      Tên môn học
                    </label>
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="VD: Vật Lý Đại Cương 1, Giải Tích 2..."
                      data-testid="course-name-input"
                      className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2 text-xs font-bold text-[#18181B] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-[11px] font-bold text-[#52525B]">
                      Ngày thi cuối kì (tùy chọn)
                    </label>
                    <input
                      type="date"
                      value={examDateInput}
                      onChange={(e) => setExamDateInput(e.target.value)}
                      data-testid="course-exam-date-input"
                      className="w-full rounded-xl border-2 border-[#18181B] bg-[#FFFDF7] px-3 py-2 font-mono text-xs font-bold text-[#18181B] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-[#52525B]">
                      Màu nhận diện:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {COURSE_COLOR_PRESETS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setColorInput(hex)}
                          aria-label={`Chọn màu ${hex}`}
                          style={{ backgroundColor: hex }}
                          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#18181B] transition ${
                            colorInput === hex
                              ? 'scale-110 ring-2 ring-[#18181B] ring-offset-1'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          {colorInput === hex ? (
                            <Check className="h-3.5 w-3.5 text-white" />
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Assign documents checklist */}
                {documents.length > 0 ? (
                  <div className="space-y-1.5 border-t border-[#E4E4E7] pt-3">
                    <div className="text-[11px] font-black text-[#18181B]">
                      Gắn nhanh tài liệu vào môn này (
                      {selectedDocIds.length} đã chọn):
                    </div>
                    <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#D4D4D8] bg-[#FFFDF7] p-2">
                      {documents.map((doc) => {
                        const checked = selectedDocIds.includes(doc.id);
                        const currentCourse = courses.find(
                          (c) => c.id === doc.courseId
                        );
                        return (
                          <label
                            key={doc.id}
                            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs hover:bg-white"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedDocIds((prev) =>
                                    prev.includes(doc.id)
                                      ? prev.filter((id) => id !== doc.id)
                                      : [...prev, doc.id]
                                  )
                                }
                                className="h-3.5 w-3.5 accent-[#2563EB]"
                              />
                              <span className="truncate font-bold text-[#18181B]">
                                {doc.title}
                              </span>
                            </span>
                            {currentCourse ? (
                              <span
                                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-black text-white"
                                style={{ backgroundColor: currentCourse.color }}
                              >
                                {currentCourse.name}
                              </span>
                            ) : (
                              <span className="shrink-0 text-[10px] font-semibold text-[#71717A]">
                                Chưa phân môn
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {errorMsg ? (
                  <div className="rounded-xl border border-[#F43F5E] bg-[#FFE4E6] px-3 py-2 text-xs font-bold text-[#9F1239]">
                    {errorMsg}
                  </div>
                ) : null}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    data-testid="save-course-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#10B981] px-4 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm transition hover:brightness-105 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {editingCourse ? 'Lưu Thay Đổi Môn' : 'Tạo Môn Học'}
                  </button>
                </div>
              </form>

              {/* Existing courses list */}
              <div className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wide text-[#52525B]">
                  Danh sách môn học ({courses.length})
                </h3>
                {courses.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-white p-4 text-center text-xs font-medium text-[#52525B]">
                    Chưa có môn học nào. Tạo môn đầu tiên ở khung trên để tách
                    riêng lịch thi và ngân hàng đề!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {courses.map((c) => {
                      const docCount = docCountByCourse.get(c.id) ?? 0;
                      const days = mounted ? getDaysUntilExam(c.examDate) : null;
                      return (
                        <div
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#18181B] bg-white px-3.5 py-2.5 shadow-tactile-sm"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-4 w-4 shrink-0 rounded-full border-2 border-[#18181B]"
                              style={{ backgroundColor: c.color }}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-black text-[#18181B] sm:text-sm">
                                {c.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#52525B]">
                                <span>{docCount} tài liệu</span>
                                {c.examDate ? (
                                  <span className="inline-flex items-center gap-1 font-mono text-[#1D4ED8]">
                                    <CalendarClock className="h-3 w-3" />
                                    {c.examDate}
                                    {days !== null
                                      ? ` (${days >= 0 ? `Còn ${days} ngày` : 'Đã qua'})`
                                      : ''}
                                  </span>
                                ) : (
                                  <span>Chưa đặt ngày thi</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditCourse(c)}
                              className="inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-black text-[#1D4ED8] hover:brightness-95"
                            >
                              <Pencil className="h-3 w-3" />
                              Sửa
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteCourse(c.id)}
                              className={`inline-flex items-center gap-1 rounded-xl border-2 border-[#18181B] px-2.5 py-1 text-[11px] font-black ${
                                confirmDeleteId === c.id
                                  ? 'bg-[#F43F5E] text-white'
                                  : 'bg-[#FFE4E6] text-[#BE123C]'
                              }`}
                            >
                              <Trash2 className="h-3 w-3" />
                              {confirmDeleteId === c.id ? 'Xác nhận xóa?' : 'Xóa'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
