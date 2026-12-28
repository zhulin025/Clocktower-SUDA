@preconcurrency import AVFoundation
import UIKit

/// Only launched after the player taps 扫码加入. No images are saved.
final class InviteScanner: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    var finished: ((String?, String?) -> Void)?
    private let camera = AVCaptureSession()
    private let stream = DispatchQueue(label: "win.halili.clocktower.qr")
    private let preview = AVCaptureVideoPreviewLayer()
    private let frame = UIView()
    private var completed = false
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override var prefersStatusBarHidden: Bool { true }
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.03,green: 0.08,blue: 0.10,alpha: 1)
        preview.videoGravity = .resizeAspectFill
        view.layer.addSublayer(preview)
        let label = UILabel()
        label.text = "  扫描「钟楼行动」房间二维码  "
        label.font = .systemFont(ofSize: 16, weight:.semibold)
        label.backgroundColor = UIColor.black.withAlphaComponent(0.68)
        label.textColor = .white
        label.textAlignment = .center
        label.layer.cornerRadius = 10
        label.clipsToBounds = true
        let cancel = UIButton(type:.system)
        cancel.setTitle("  取消  ", for:.normal)
        cancel.tintColor = .white
        cancel.backgroundColor = UIColor.black.withAlphaComponent(0.7)
        cancel.layer.cornerRadius = 9
        cancel.addTarget(self, action:#selector(onCancel),for:.touchUpInside)
        frame.layer.borderWidth = 2
        frame.layer.borderColor = UIColor.systemYellow.cgColor
        frame.layer.cornerRadius = 15
        for v in [label,frame,cancel] { v.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(v) }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            frame.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
            frame.centerYAnchor.constraint(equalTo: safe.centerYAnchor, constant: -16),
            frame.widthAnchor.constraint(equalTo: frame.heightAnchor),
            frame.heightAnchor.constraint(equalTo: safe.heightAnchor, multiplier: 0.62),
            label.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
            label.topAnchor.constraint(equalTo: frame.bottomAnchor,constant: 12),
            label.heightAnchor.constraint(equalToConstant: 36),
            cancel.topAnchor.constraint(equalTo: safe.topAnchor,constant: 12),
            cancel.leadingAnchor.constraint(equalTo: safe.leadingAnchor,constant: 15),
            cancel.heightAnchor.constraint(equalToConstant: 44),
            cancel.widthAnchor.constraint(equalToConstant: 76)
        ])
    }
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        Task {
            guard await AVCaptureDevice.requestAccess(for:.video) else {
                complete(nil,"相机权限未开启，也可以粘贴邀请链接。");return
            }
            guard !completed else { return }
            guard let device = AVCaptureDevice.default(for:.video),let input = try? AVCaptureDeviceInput(device:device),camera.canAddInput(input) else {
                complete(nil,"相机不可用，可手动输入地址和房间码。");return
            }
            camera.addInput(input)
            let output = AVCaptureMetadataOutput()
            guard camera.canAddOutput(output) else { complete(nil,"无法读取二维码，请手动输入。");return }
            camera.addOutput(output)
            output.setMetadataObjectsDelegate(self, queue:.main)
            output.metadataObjectTypes = [.qr]
            preview.session = camera
            view.setNeedsLayout()
            stream.async { [camera] in camera.startRunning() }
        }
    }
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview.frame = view.bounds
        if let c = preview.connection, c.isVideoOrientationSupported {
            c.videoOrientation = view.window?.windowScene?.interfaceOrientation == .landscapeLeft ? .landscapeLeft : .landscapeRight
        }
    }
    @objc private func onCancel() { complete(nil,nil) }
    private func complete(_ value: String?,_ error: String?) {
        guard !completed else { return }
        completed = true
        stream.async { [camera] in camera.stopRunning() }
        dismiss(animated:true) { [finished] in finished?(value,error) }
    }
    nonisolated func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput metadataObjects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard let value = (metadataObjects.first as? AVMetadataMachineReadableCodeObject)?.stringValue else { return }
        Task { @MainActor in complete(String(value.prefix(200)),nil) }
    }
}
