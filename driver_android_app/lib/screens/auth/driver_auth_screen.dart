import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../providers/driver_providers.dart';

class DriverAuthScreen extends ConsumerStatefulWidget {
  const DriverAuthScreen({super.key});

  @override
  ConsumerState<DriverAuthScreen> createState() => _DriverAuthScreenState();
}

class _DriverAuthScreenState extends ConsumerState<DriverAuthScreen> {
  final _phoneCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  bool _otpSent = false;

  Future<void> _sendOtp() async {
    final raw = _phoneCtrl.text.trim();
    if (raw.length < 10) return;
    final phone = raw.startsWith('+') ? raw : '+91$raw';
    await ref.read(driverAuthProvider.notifier).requestOtp(phone);
    if (!mounted) return;
    if (ref.read(driverAuthProvider).error == null) {
      setState(() => _otpSent = true);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('OTP sent to your mobile number. Please enter the 6-digit code.')),
      );
    }
  }

  Future<void> _verifyOtp() async {
    final raw = _phoneCtrl.text.trim();
    final phone = raw.startsWith('+') ? raw : '+91$raw';
    await ref.read(driverAuthProvider.notifier).verifyOtp(
          phone: phone,
          otp: _otpCtrl.text.trim(),
          fullName: _nameCtrl.text.trim(),
        );
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(driverAuthProvider);
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 28),
              Container(
                width: 68,
                height: 68,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: cs.primaryContainer,
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Icon(Icons.local_shipping_rounded, size: 36, color: cs.primary),
              ),
              const SizedBox(height: 16),
              Text('Smart Return Ride — Partner',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
              const SizedBox(height: 4),
              Text('Earn on every empty return trip with passengers or goods loads',
                  style: TextStyle(color: cs.onSurfaceVariant)),
              const SizedBox(height: 28),
              if (auth.error != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Text(auth.error!, style: TextStyle(color: cs.error)),
                ),
              TextField(
                controller: _phoneCtrl,
                enabled: !_otpSent,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  labelText: 'Driver Mobile Number',
                  prefixText: '+91 ',
                  prefixIcon: Icon(Icons.phone_android),
                ),
              ),
              const SizedBox(height: 12),
              if (!_otpSent)
                TextField(
                  controller: _nameCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Full Name (as on Driving Licence)',
                    prefixIcon: Icon(Icons.badge_outlined),
                  ),
                ),
              if (_otpSent) ...[
                TextField(
                  controller: _otpCtrl,
                  keyboardType: TextInputType.number,
                  maxLength: 6,
                  decoration: const InputDecoration(labelText: 'Enter 6-Digit OTP'),
                ),
                TextButton(
                  onPressed: () => setState(() => _otpSent = false),
                  child: const Text('Change mobile number'),
                ),
              ],
              const SizedBox(height: 20),
              FilledButton(
                onPressed: auth.loading ? null : (_otpSent ? _verifyOtp : _sendOtp),
                child: auth.loading
                    ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : Text(_otpSent ? 'Verify OTP & Sign In' : 'Send OTP'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
