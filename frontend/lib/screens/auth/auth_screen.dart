import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/localization/app_localizations.dart';
import '../../providers/app_providers.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  bool _isRegister = false;
  final _fullNameCtrl = TextEditingController();
  final _identifierCtrl = TextEditingController(); // Mobile or Email
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _confirmPasswordCtrl = TextEditingController();
  String _selectedRole = 'customer'; // 'customer' or 'driver'
  bool _acceptTerms = false;
  bool _obscurePass = true;

  Future<void> _submitAuth() async {
    final identifier = _identifierCtrl.text.trim();
    final password = _passwordCtrl.text.trim();

    if (identifier.isEmpty || password.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter your mobile number or email and password')),
      );
      return;
    }

    if (_isRegister) {
      final name = _fullNameCtrl.text.trim();
      final confirm = _confirmPasswordCtrl.text.trim();
      if (name.length < 2) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter your full name')));
        return;
      }
      if (password.length < 6) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Password must be at least 6 characters')));
        return;
      }
      if (password != confirm) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Passwords do not match')));
        return;
      }
      if (!_acceptTerms) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Please accept Terms and Conditions')));
        return;
      }

      await ref.read(authProvider.notifier).registerWithPassword(
        fullName: name,
        identifier: identifier,
        password: password,
        role: _selectedRole,
      );
    } else {
      await ref.read(authProvider.notifier).loginWithPassword(
        identifier: identifier,
        password: password,
        role: _selectedRole,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);
    final loc = AppLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 16),
              // App Logo & Transport Header Banner
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFF0F172A), Color(0xFF1E293B)],
                  ),
                  borderRadius: BorderRadius.circular(24),
                  boxShadow: [
                    BoxShadow(color: Colors.black.withOpacity(0.08), blurRadius: 16, offset: const Offset(0, 6)),
                  ],
                ),
                child: Column(
                  children: [
                    Container(
                      width: 64,
                      height: 64,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: const Color(0xFFFF6B00),
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: const Icon(Icons.local_shipping_rounded, size: 36, color: Colors.white),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      loc.tr('app_title'),
                      style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Passenger & Goods Transportation • Empty Return Matching',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Color(0xFF94A3B8), fontSize: 12, fontWeight: FontWeight.w500),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),

              // Segmented Toggle: Sign In vs Register
              Container(
                decoration: BoxDecoration(
                  color: Colors.grey.shade200,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: InkWell(
                        onTap: () => setState(() => _isRegister = false),
                        borderRadius: BorderRadius.circular(14),
                        child: Container(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          decoration: BoxDecoration(
                            color: !_isRegister ? Colors.white : Colors.transparent,
                            borderRadius: BorderRadius.circular(14),
                            boxShadow: !_isRegister
                                ? [BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 6)]
                                : [],
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            'Sign In',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: !_isRegister ? const Color(0xFFFF6B00) : Colors.grey.shade700,
                            ),
                          ),
                        ),
                      ),
                    ),
                    Expanded(
                      child: InkWell(
                        onTap: () => setState(() => _isRegister = true),
                        borderRadius: BorderRadius.circular(14),
                        child: Container(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          decoration: BoxDecoration(
                            color: _isRegister ? Colors.white : Colors.transparent,
                            borderRadius: BorderRadius.circular(14),
                            boxShadow: _isRegister
                                ? [BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 6)]
                                : [],
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            'Register Account',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: _isRegister ? const Color(0xFFFF6B00) : Colors.grey.shade700,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),

              if (auth.error != null)
                Container(
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                    color: Colors.red.shade50,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: Colors.red.shade200),
                  ),
                  child: Text(auth.error!, style: TextStyle(color: Colors.red.shade800, fontSize: 13)),
                ),

              // Role Selection
              Row(
                children: [
                  const Text('Select Role:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                  const SizedBox(width: 12),
                  ChoiceChip(
                    label: const Text('Customer'),
                    selected: _selectedRole == 'customer',
                    selectedColor: const Color(0xFFFF6B00),
                    labelStyle: TextStyle(color: _selectedRole == 'customer' ? Colors.white : Colors.black87),
                    onSelected: (s) => setState(() => _selectedRole = 'customer'),
                  ),
                  const SizedBox(width: 8),
                  ChoiceChip(
                    label: const Text('Driver Partner'),
                    selected: _selectedRole == 'driver',
                    selectedColor: const Color(0xFF0052CC),
                    labelStyle: TextStyle(color: _selectedRole == 'driver' ? Colors.white : Colors.black87),
                    onSelected: (s) => setState(() => _selectedRole = 'driver'),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              if (_isRegister) ...[
                TextField(
                  controller: _fullNameCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Full Name',
                    prefixIcon: Icon(Icons.person_outline),
                  ),
                ),
                const SizedBox(height: 12),
              ],

              TextField(
                controller: _identifierCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(
                  labelText: 'Mobile Number or Email',
                  prefixIcon: Icon(Icons.phone_android),
                  hintText: 'e.g. 9823001101 or user@email.com',
                ),
              ),
              const SizedBox(height: 12),

              if (_isRegister) ...[
                TextField(
                  controller: _emailCtrl,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(
                    labelText: 'Email Address (Optional)',
                    prefixIcon: Icon(Icons.email_outlined),
                  ),
                ),
                const SizedBox(height: 12),
              ],

              TextField(
                controller: _passwordCtrl,
                obscureText: _obscurePass,
                decoration: InputDecoration(
                  labelText: _isRegister ? 'Create Password' : 'Password',
                  prefixIcon: const Icon(Icons.lock_outline),
                  suffixIcon: IconButton(
                    icon: Icon(_obscurePass ? Icons.visibility_off : Icons.visibility),
                    onPressed: () => setState(() => _obscurePass = !_obscurePass),
                  ),
                ),
              ),
              const SizedBox(height: 12),

              if (_isRegister) ...[
                TextField(
                  controller: _confirmPasswordCtrl,
                  obscureText: _obscurePass,
                  decoration: const InputDecoration(
                    labelText: 'Confirm Password',
                    prefixIcon: Icon(Icons.lock_reset),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Checkbox(
                      value: _acceptTerms,
                      activeColor: const Color(0xFFFF6B00),
                      onChanged: (v) => setState(() => _acceptTerms = v ?? false),
                    ),
                    const Expanded(
                      child: Text(
                        'I accept the Terms and Conditions of Smart Return Ride',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
                      ),
                    ),
                  ],
                ),
              ],

              if (!_isRegister)
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Password reset instructions will be sent to your registered email or phone.')),
                      );
                    },
                    child: const Text('Forgot Password?', style: TextStyle(fontWeight: FontWeight.bold)),
                  ),
                ),

              const SizedBox(height: 16),
              FilledButton(
                style: FilledButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  backgroundColor: _selectedRole == 'customer' ? const Color(0xFFFF6B00) : const Color(0xFF0052CC),
                ),
                onPressed: auth.loading ? null : _submitAuth,
                child: auth.loading
                    ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : Text(
                        _isRegister ? 'Register Account' : 'Sign In',
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
