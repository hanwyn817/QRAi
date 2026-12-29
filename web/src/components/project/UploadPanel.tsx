import { Button, ProgressBar } from "@fluentui/react-components";
import { CloudArrowUpRegular } from "@fluentui/react-icons";
import React from "react";

export interface ProjectFile {
    id: string;
    filename: string;
    type: string;
    status: string;
}

interface UploadPanelProps {
    projectId: string;
    disabled: boolean;
    title: string;
    description: string;
    type: "sop" | "literature";
    files: ProjectFile[];
    dragOver: boolean;
    uploadState: { active: boolean; done: number; total: number };
    progress: number;
    onDragChange: (type: "sop" | "literature", active: boolean) => void;
    onDropFiles: (type: "sop" | "literature", files: FileList) => void;
    onDeleteFile: (fileId: string, filename: string) => void;
}

export function UploadPanel({
    projectId,
    disabled,
    title,
    description,
    type,
    files,
    dragOver,
    uploadState,
    progress,
    onDragChange,
    onDropFiles,
    onDeleteFile
}: UploadPanelProps) {
    return (
        <div className="upload-box">
            <h4>{title}</h4>
            <p className="muted">{description}</p>
            <div
                className={`drop-zone ${dragOver ? "active" : ""}`}
                onDragOver={(e) => {
                    e.preventDefault();
                    onDragChange(type, !disabled);
                }}
                onDragLeave={() => onDragChange(type, false)}
                onDrop={(e) => {
                    e.preventDefault();
                    onDragChange(type, false);
                    if (!disabled && e.dataTransfer.files.length > 0) {
                        onDropFiles(type, e.dataTransfer.files);
                    }
                }}
            >
                <input
                    className="file-input" disabled={disabled} aria-label={title}
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    multiple
                    onChange={(e) => {
                        const selected = e.target.files;
                        if (selected) {
                            onDropFiles(type, selected);
                        }
                        e.currentTarget.value = "";
                    }}
                />
                <div className="drop-hint"><CloudArrowUpRegular fontSize={26}/><span><b>选择文件</b> 或拖放到这里</span><small>PDF、DOCX、TXT、MD · 可多选</small></div>
                {uploadState.active ? (
                    <div className="upload-progress">
                        <div className="upload-label">
                            正在上传 {uploadState.done}/{uploadState.total}
                        </div>
                        <ProgressBar aria-label={title} value={progress} max={100}/>
                    </div>
                ) : null}
            </div>
            <div className="file-list">
                {files.filter((f) => f.type === type).map((file) => (
                    <div key={file.id} className="file-item">
                        <div>
                            <a href={`${import.meta.env.VITE_API_BASE ?? ""}/api/projects/${projectId}/files/${file.id}/download`} download={file.filename} title="下载文件">{file.filename}</a>
                            <span className="muted"> · {file.status === "parsed" ? "已解析" : file.status === "uploaded" ? "已上传" : file.status}</span>
                        </div>
                        <Button appearance="subtle" disabled={disabled} className="text-button" onClick={() => onDeleteFile(file.id, file.filename)}>
                            删除
                        </Button>
                    </div>
                ))}
            </div>
        </div>
    );
}
