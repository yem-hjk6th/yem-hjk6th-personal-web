// Bending of six maple strips over 3.6 hours, read back from the page's documentation clip (camera estimates, not the paper's
// measurements), and the end radii of the held-out strip: measured and as each model predicted it (validation table of the study).
export const HOURS = 3.6, FREE = 127, HELD = 8, WOOD = 5, GLASS = 0.2, WIDE = 45, TOP = 38; // mm: free length, length in the clamp, layers, width, height of the clamp
export const X = [-242.6, -134.7, -40.2, 49.7, 141.9, 242.6]; // places of the clamps, mm
export const LEAN = [0.023, 0.1157, -0.0168, -0.0103, 0.0342, 0.0072]; // tilt in the clamp, rad, + = towards the wood side
export const COURSE = [ // curvature in 1e-6 per mm, 61 readings from 0 to 3.6 h
  [864, 885, 912, 947, 972, 1084, 1260, 1419, 1538, 1618, 1655, 1728, 1823, 1903, 1990, 2065, 2138, 2225, 2313, 2401, 2491, 2547, 2598, 2656, 2699, 2747, 2795, 2832, 2847, 2887, 2942, 3005, 3067, 3103, 3105, 3090, 3063, 3053, 3072, 3105, 3140, 3142, 3128, 3119, 3118, 3119, 3123, 3113, 3108, 3114, 3116, 3148, 3189, 3202, 3192, 3165, 3126, 3122, 3137, 3149, 3141],
  [1120, 1250, 1393, 1539, 1675, 1811, 1957, 2084, 2205, 2275, 2346, 2468, 2601, 2774, 2923, 3044, 3168, 3296, 3403, 3519, 3595, 3676, 3743, 3815, 3902, 3999, 4117, 4226, 4310, 4389, 4466, 4522, 4571, 4637, 4705, 4762, 4832, 4883, 4912, 4950, 4976, 4992, 5014, 5036, 5055, 5063, 5070, 5092, 5130, 5181, 5210, 5226, 5223, 5234, 5246, 5249, 5254, 5266, 5279, 5292, 5302],
  [-573, -814, -636, -220, 194, 540, 678, 628, 721, 863, 991, 1092, 1159, 1240, 1404, 1647, 2046, 2489, 2850, 3010, 3054, 3036, 3026, 2992, 2949, 2898, 2841, 2793, 2736, 2687, 2709, 2788, 2880, 2975, 3055, 3102, 3148, 3182, 3207, 3233, 3302, 3372, 3444, 3507, 3550, 3580, 3611, 3654, 3714, 3794, 3877, 3943, 4000, 4040, 4075, 4104, 4142, 4184, 4226, 4244, 4225],
  [682, 722, 807, 918, 1030, 1145, 1246, 1376, 1505, 1626, 1731, 1835, 1943, 2046, 2137, 2222, 2283, 2390, 2490, 2590, 2710, 2822, 2926, 3045, 3133, 3216, 3273, 3319, 3365, 3450, 3530, 3589, 3636, 3700, 3775, 3842, 3900, 3951, 4019, 4091, 4123, 4115, 4118, 4118, 4143, 4176, 4217, 4232, 4263, 4300, 4345, 4393, 4429, 4430, 4417, 4411, 4422, 4452, 4487, 4509, 4504],
  [1353, 1412, 1512, 1636, 1765, 1889, 1999, 2112, 2204, 2295, 2374, 2470, 2587, 2699, 2786, 2867, 2902, 2945, 3014, 3100, 3203, 3304, 3374, 3454, 3517, 3593, 3672, 3739, 3794, 3858, 3917, 3982, 4051, 4112, 4165, 4212, 4250, 4291, 4336, 4370, 4403, 4439, 4477, 4497, 4510, 4540, 4586, 4644, 4716, 4749, 4773, 4805, 4821, 4844, 4893, 4920, 4956, 4989, 5002, 5014, 5036],
  [564, 639, 730, 832, 945, 1056, 1161, 1265, 1361, 1462, 1570, 1669, 1760, 1839, 1910, 1983, 2055, 2137, 2214, 2283, 2352, 2413, 2469, 2532, 2596, 2656, 2741, 2826, 2914, 2997, 3062, 3122, 3191, 3267, 3344, 3412, 3453, 3484, 3524, 3574, 3620, 3659, 3681, 3716, 3749, 3784, 3824, 3817, 3855, 3878, 3883, 3927, 3983, 4018, 4078, 4084, 4087, 4102, 4108, 4111, 4108],
];
export const PARTS = { chamber: ['sensors', 'inside', 'tanks', 'boards', 'display', 'relay'], bending: ['maple', 'glass', 'webcam'], prediction: ['measured', 'predicted'] }; // what the labels name, numbered in this order on phones
export const MEASURED = 101;
export const MODELS = { catboost: 112, xgboost: 117, timoshenko: 123, linear: 129, ridge: 129, forest: 226, lasso: 228, tree: 471, mlp: 26, gaussian: null }; // predicted radius, mm; closest first, null = no usable value

// Curvature of strip i after h hours, 1/mm.
export function curvature(i, h) {
  const c = COURSE[i], u = Math.min(1, Math.max(0, h / HOURS)) * (c.length - 1), j = Math.min(c.length - 2, Math.floor(u));
  return (c[j] + (c[j + 1] - c[j]) * (u - j)) * 1e-6;
}
// The layer of glass fibre keeps its length; the strip follows a circle from the clamp on. s: mm along it from the clamp (below 0: inside),
// k: curvature, a0: tilt. -> [x, z, angle from the vertical, + = to the left]
export function bend(s, k, a0) {
  if (s <= 0) return [-s * Math.sin(a0), s * Math.cos(a0), a0];
  const a = a0 + k * s; if (Math.abs(k) < 1e-7) return [-s * Math.sin(a0), s * Math.cos(a0), a0];
  return [-(Math.cos(a0) - Math.cos(a)) / k, (Math.sin(a) - Math.sin(a0)) / k, a];
}
// Centre of that circle, seen from the clamp point.
export const centre = (k, a0) => [-Math.cos(a0) / k, -Math.sin(a0) / k];
